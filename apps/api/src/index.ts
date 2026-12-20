import type {
  D1Database,
  ForwardableEmailMessage,
  MessageBatch,
  Queue,
  R2Bucket,
  ScheduledController,
} from "@cloudflare/workers-types";
import { OpenAPIHono, createRoute, z } from "@hono/zod-openapi";
import { apiReference } from "@scalar/hono-api-reference";
import { parseBooking } from "@wallet/booking-parser";
import { draftLetter, exportClaim } from "@wallet/claim-generator";
import { factsSchema, journeyDetailsSchema } from "@wallet/contracts";
import * as schema from "@wallet/database";
import {
  SeededFlightProvider,
  airportSource,
  searchAirports,
} from "@wallet/flight-data";
import { provisions } from "@wallet/regulations";
import {
  distance,
  evaluate,
  evaluateUSRefund,
  evaluateVoucher,
  resolveJurisdiction,
} from "@wallet/rights-engine";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { and, eq, inArray } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { bodyLimit } from "hono/body-limit";
import { cors } from "hono/cors";
import PostalMime from "postal-mime";
import airlineData from "../../../data/airlines/airlines.json";
type Env = {
  Bindings: {
    DB: D1Database;
    EVIDENCE: R2Bucket;
    JOBS: Queue<{ id: string }>;
    AUTH_SECRET?: string;
    AUTH_URL?: string;
    INGEST_DOMAIN?: string;
  };
  Variables: { userId: string };
};
const app = new OpenAPIHono<Env>();
app.use(
  "/api/v1/*",
  cors({
    origin: [
      "http://localhost:3000",
      "http://localhost:3001",
      "http://127.0.0.1:3000",
    ],
  }),
);
app.use(
  "/api/v1/*",
  bodyLimit({
    maxSize: 5_000_000,
    onError: (c) => c.json({ error: { code: "SIZE_LIMIT" } }, 413),
  }),
);
const facts = factsSchema;
const journeyDetails = journeyDetailsSchema;
app.openapi(
  createRoute({
    method: "get",
    path: "/api/v1/health",
    responses: {
      200: {
        description: "Health status",
        content: {
          "application/json": { schema: z.object({ status: z.literal("ok") }) },
        },
      },
    },
  }),
  (c) => c.json({ status: "ok" as const }),
);
app.doc("/openapi.json", {
  openapi: "3.0.3",
  info: { title: "Rights Wallet API", version: "1.0.0" },
});
app.get("/docs", apiReference({ url: "/openapi.json" }));
const jsonSchema = z.record(z.string(), z.unknown());
app.openapi(
  createRoute({
    method: "post",
    path: "/api/v1/rights/evaluate",
    request: { body: { content: { "application/json": { schema: facts } } } },
    responses: {
      200: {
        description: "Preliminary assessment",
        content: { "application/json": { schema: jsonSchema } },
      },
      400: {
        description: "Invalid facts",
        content: { "application/json": { schema: jsonSchema } },
      },
    },
  }),
  (c) => {
    return c.json(evaluate(c.req.valid("json")));
  },
);
const coord = z.tuple([
  z.number().min(-90).max(90),
  z.number().min(-180).max(180),
]);
app.openapi(
  createRoute({
    method: "post",
    path: "/api/v1/distance/calculate",
    request: {
      body: {
        content: {
          "application/json": {
            schema: z.object({ origin: coord, destination: coord }),
          },
        },
      },
    },
    responses: {
      200: {
        description: "Great-circle distance",
        content: {
          "application/json": { schema: z.object({ kilometres: z.number() }) },
        },
      },
      400: {
        description: "Invalid coordinates",
        content: { "application/json": { schema: jsonSchema } },
      },
    },
  }),
  (c) => {
    const p = c.req.valid("json");
    return c.json({ kilometres: distance(p.origin, p.destination) });
  },
);
app.post("/api/v1/vouchers/evaluate", async (c) => {
  const p = z
    .object({
      valueMinor: z.number().int().nonnegative(),
      cashMinor: z.number().int().nonnegative().nullable(),
      expires: z.string().nullable(),
      transferable: z.boolean().nullable(),
      restricted: z.boolean(),
      refundable: z.boolean().nullable(),
      waiver: z.boolean(),
    })
    .safeParse(await c.req.json().catch(() => null));
  return p.success
    ? c.json(evaluateVoucher(p.data))
    : c.json({ error: { code: "VALIDATION" } }, 400);
});
app.post("/api/v1/rights/us-refund", async (c) => {
  const p = z
    .object({
      covered: z.boolean().nullable(),
      cancelled: z.boolean(),
      significantChange: z.boolean().nullable(),
      acceptedAlternative: z.boolean().nullable(),
    })
    .safeParse(await c.req.json().catch(() => null));
  return p.success
    ? c.json(evaluateUSRefund(p.data))
    : c.json({ error: { code: "VALIDATION" } }, 400);
});
app.post("/api/v1/rights/jurisdiction", async (c) => {
  const p = z
    .object({
      originCountry: z.string().length(2),
      destinationCountry: z.string().length(2),
      operatingCarrierRegion: z.enum(["EU", "UK", "other", "unknown"]),
      singleTicket: z.boolean().nullable(),
      passengerQualified: z.boolean().nullable(),
      benefitsReceived: z.boolean().nullable(),
    })
    .safeParse(await c.req.json().catch(() => null));
  return p.success
    ? c.json(resolveJurisdiction(p.data))
    : c.json({ error: { code: "VALIDATION" } }, 400);
});
app.get("/api/v1/airlines", (c) => {
  const q = (c.req.query("q") || "").toLowerCase(),
    limit = Number(c.req.query("limit") || 20);
  if (!Number.isInteger(limit) || limit < 1 || limit > 100)
    return c.json({ error: { code: "VALIDATION" } }, 400);
  return c.json({
    items: airlineData.airlines
      .filter((a) =>
        [a.name, a.iata, a.icao].some((v) => v.toLowerCase().includes(q)),
      )
      .slice(0, limit),
    provenance: {
      source: airlineData.source,
      license: airlineData.license,
      retrievedAt: airlineData.retrievedAt,
    },
    dataset: "/api/v1/airlines/dataset",
  });
});
app.get("/api/v1/airlines/dataset", (c) => c.json(airlineData));
app.post("/api/v1/bookings/import", async (c) => {
  const p = z
    .object({ text: z.string().min(1).max(10000) })
    .safeParse(await c.req.json().catch(() => null));
  return p.success
    ? c.json({
        extracted: parseBooking(p.data.text),
        requiresConfirmation: true,
      })
    : c.json({ error: { code: "VALIDATION" } }, 400);
});
app.get("/api/v1/airports", (c) => {
  const query = c.req.query("q") || "";
  const limit = Number(c.req.query("limit") || 20);
  if (!Number.isInteger(limit) || limit < 1 || limit > 100)
    return c.json({ error: { code: "VALIDATION" } }, 400);
  return c.json({
    items: searchAirports(query, limit),
    provenance: airportSource,
  });
});
app.get("/api/v1/demo/flight", async (c) =>
  c.json(await new SeededFlightProvider().get("DEMO 101", "2026-12-19")),
);
app.get("/api/v1/regulations", (c) =>
  c.json({
    items: provisions.filter(
      (p) =>
        (!c.req.query("jurisdiction") ||
          p.jurisdiction === c.req.query("jurisdiction")) &&
        (!c.req.query("q") ||
          JSON.stringify(p)
            .toLowerCase()
            .includes(c.req.query("q")!.toLowerCase())),
    ),
  }),
);
function auth(env: Env["Bindings"]) {
  if (!env.AUTH_SECRET || !env.AUTH_URL) return null;
  return betterAuth({
    secret: env.AUTH_SECRET,
    baseURL: env.AUTH_URL,
    trustedOrigins: env.AUTH_URL.includes("localhost")
      ? ["http://localhost:3000", "http://localhost:3001"]
      : [],
    database: drizzleAdapter(drizzle(env.DB, { schema }), {
      provider: "sqlite",
      schema,
    }),
    emailAndPassword: { enabled: true },
    user: {
      deleteUser: {
        enabled: true,
        beforeDelete: async (user) => {
          const objects = await env.DB.prepare(
            "SELECT object_key FROM evidence WHERE owner_id = ?",
          )
            .bind(user.id)
            .all<{ object_key: string }>();
          for (const row of objects.results)
            await env.EVIDENCE.delete(row.object_key);
          const id = user.id;
          await env.DB.batch([
            env.DB.prepare(
              "DELETE FROM claim_events WHERE claim_id IN (SELECT id FROM claims WHERE owner_id = ?)",
            ).bind(id),
            ...[
              "claims",
              "assessments",
              "flight_observations",
              "expenses",
              "journeys",
              "notifications",
              "reminders",
              "evidence",
              "api_keys",
              "inbox_aliases",
              "booking_inbox",
            ].map((table) =>
              env.DB.prepare(
                "DELETE FROM " + table + " WHERE owner_id = ?",
              ).bind(id),
            ),
          ]);
        },
      },
    },
  });
}
app.on(["GET", "POST"], "/api/auth/*", async (c) => {
  const a = auth(c.env);
  if (!a) return c.json({ error: { code: "AUTH_NOT_CONFIGURED" } }, 503);
  if (c.req.method === "POST" && /\/(sign-in|sign-up)\//.test(c.req.path)) {
    const key =
      "auth:" + (await hashKey(c.req.header("CF-Connecting-IP") || "local"));
    const count = await c.env.DB.prepare(
      "INSERT INTO rate_windows (key_id, window, count) VALUES (?, ?, 1) ON CONFLICT(key_id, window) DO UPDATE SET count = count + 1 RETURNING count",
    )
      .bind(key, Math.floor(Date.now() / 60000))
      .first<{ count: number }>();
    if (!count || count.count > 10)
      return c.json({ error: { code: "RATE_LIMITED" } }, 429, {
        "Retry-After": "60",
      });
  }
  return a.handler(c.req.raw);
});
const requireSession = async (
  c: import("hono").Context<Env>,
  next: import("hono").Next,
) => {
  const a = auth(c.env);
  if (!a) return c.json({ error: { code: "AUTH_NOT_CONFIGURED" } }, 503);
  if (!["GET", "HEAD", "OPTIONS"].includes(c.req.method)) {
    const origin = c.req.header("origin");
    const allowed = [
      new URL(c.env.AUTH_URL!).origin,
      ...(c.env.AUTH_URL!.startsWith("http://localhost")
        ? ["http://localhost:3000", "http://localhost:3001"]
        : []),
    ];
    if (!origin || !allowed.includes(origin))
      return c.json({ error: { code: "INVALID_ORIGIN" } }, 403);
  }
  const session = await a.api.getSession({ headers: c.req.raw.headers });
  if (!session) return c.json({ error: { code: "UNAUTHORIZED" } }, 401);
  c.set("userId", session.user.id);
  await next();
};
app.use("/api/v1/journeys*", requireSession);
app.use("/api/v1/evidence*", requireSession);
app.use("/api/v1/reminders*", requireSession);
app.use("/api/v1/notifications*", requireSession);
app.use("/api/v1/account*", requireSession);
app.use("/api/v1/claims*", requireSession);
app.use("/api/v1/inbox*", requireSession);
app.use("/api/v1/keys*", requireSession);
async function hashKey(key: string) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(key),
  );
  return Array.from(new Uint8Array(digest), (v) =>
    v.toString(16).padStart(2, "0"),
  ).join("");
}
app.get("/api/v1/account/export", async (c) => {
  const id = c.get("userId"),
    db = drizzle(c.env.DB);
  const [
    journeys,
    claims,
    assessments,
    evidence,
    reminders,
    notifications,
    inbox,
    keys,
    expenses,
    observations,
    profile,
  ] = await Promise.all([
    db.select().from(schema.journeys).where(eq(schema.journeys.ownerId, id)),
    db.select().from(schema.claims).where(eq(schema.claims.ownerId, id)),
    db
      .select()
      .from(schema.assessments)
      .where(eq(schema.assessments.ownerId, id)),
    db
      .select({
        id: schema.evidence.id,
        contentType: schema.evidence.contentType,
      })
      .from(schema.evidence)
      .where(eq(schema.evidence.ownerId, id)),
    db.select().from(schema.reminders).where(eq(schema.reminders.ownerId, id)),
    db
      .select()
      .from(schema.notifications)
      .where(eq(schema.notifications.ownerId, id)),
    db
      .select()
      .from(schema.bookingInbox)
      .where(eq(schema.bookingInbox.ownerId, id)),
    db
      .select({
        id: schema.apiKeys.id,
        label: schema.apiKeys.label,
        createdAt: schema.apiKeys.createdAt,
      })
      .from(schema.apiKeys)
      .where(eq(schema.apiKeys.ownerId, id)),
    db.select().from(schema.expenses).where(eq(schema.expenses.ownerId, id)),
    db
      .select()
      .from(schema.observations)
      .where(eq(schema.observations.ownerId, id)),
    db
      .select({
        id: schema.user.id,
        name: schema.user.name,
        email: schema.user.email,
      })
      .from(schema.user)
      .where(eq(schema.user.id, id)),
  ]);
  const events = claims.length
    ? await db
        .select()
        .from(schema.claimEvents)
        .where(
          inArray(
            schema.claimEvents.claimId,
            claims.map((cl) => cl.id),
          ),
        )
    : [];
  return c.json(
    {
      profile,
      journeys,
      claims,
      assessments,
      evidence,
      reminders,
      notifications,
      inbox,
      keys,
      events,
      expenses,
      observations,
    },
    200,
    { "Cache-Control": "no-store" },
  );
});
const claimStatuses = [
  "Draft",
  "Evidence gathering",
  "Submitted",
  "Awaiting response",
  "Additional information requested",
  "Accepted",
  "Rejected",
  "Partially accepted",
  "Escalation",
  "Resolved",
] as const;
async function ownedClaim(env: Env["Bindings"], ownerId: string, id: string) {
  const [claim] = await drizzle(env.DB)
    .select()
    .from(schema.claims)
    .where(and(eq(schema.claims.id, id), eq(schema.claims.ownerId, ownerId)))
    .limit(1);
  return claim;
}
app.post("/api/v1/claims", async (c) => {
  const p = z
    .object({ journeyId: z.string().uuid() })
    .safeParse(await c.req.json().catch(() => null));
  if (!p.success) return c.json({ error: { code: "VALIDATION" } }, 400);
  const db = drizzle(c.env.DB),
    ownerId = c.get("userId");
  const [j] = await db
    .select()
    .from(schema.journeys)
    .where(
      and(
        eq(schema.journeys.id, p.data.journeyId),
        eq(schema.journeys.ownerId, ownerId),
      ),
    )
    .limit(1);
  if (!j || !j.details)
    return c.json({ error: { code: "JOURNEY_NOT_FOUND" } }, 404);
  const id = crypto.randomUUID(),
    letter = draftLetter(JSON.parse(j.details));
  await db
    .insert(schema.claims)
    .values({ id, ownerId, journeyId: j.id, status: "Draft", letter })
    .onConflictDoNothing();
  const [claim] = await db
    .select()
    .from(schema.claims)
    .where(
      and(
        eq(schema.claims.journeyId, j.id),
        eq(schema.claims.ownerId, ownerId),
      ),
    )
    .limit(1);
  return c.json(claim, 201);
});
app.get("/api/v1/claims/:id", async (c) => {
  const claim = await ownedClaim(c.env, c.get("userId"), c.req.param("id"));
  if (!claim) return c.json({ error: { code: "NOT_FOUND" } }, 404);
  const events = await drizzle(c.env.DB)
    .select()
    .from(schema.claimEvents)
    .where(eq(schema.claimEvents.claimId, claim.id));
  return c.json({ ...claim, events });
});
app.patch("/api/v1/claims/:id", async (c) => {
  const claim = await ownedClaim(c.env, c.get("userId"), c.req.param("id"));
  if (!claim) return c.json({ error: { code: "NOT_FOUND" } }, 404);
  const p = z
    .object({
      status: z.enum(claimStatuses),
      letter: z.string().max(30000),
      submittedAt: z.iso.date().nullable().optional(),
      claimedMinor: z.number().int().nonnegative().nullable().optional(),
      acceptedMinor: z.number().int().nonnegative().nullable().optional(),
      currency: z
        .string()
        .regex(/^[A-Z]{3}$/)
        .nullable()
        .optional(),
      note: z.string().max(1000).optional(),
    })
    .safeParse(await c.req.json().catch(() => null));
  if (!p.success) return c.json({ error: { code: "VALIDATION" } }, 400);
  const { note, ...changes } = p.data,
    db = drizzle(c.env.DB);
  await db
    .update(schema.claims)
    .set(changes)
    .where(eq(schema.claims.id, claim.id));
  if (changes.status !== claim.status || note)
    await db
      .insert(schema.claimEvents)
      .values({
        id: crypto.randomUUID(),
        claimId: claim.id,
        status: changes.status,
        note: note || "Status updated",
        createdAt: Date.now(),
      });
  return c.json({ updated: true });
});
app.post("/api/v1/claims/:id/generate", async (c) => {
  const claim = await ownedClaim(c.env, c.get("userId"), c.req.param("id"));
  if (!claim) return c.json({ error: { code: "NOT_FOUND" } }, 404);
  const db = drizzle(c.env.DB);
  const [j] = await db
    .select()
    .from(schema.journeys)
    .where(
      and(
        eq(schema.journeys.id, claim.journeyId),
        eq(schema.journeys.ownerId, c.get("userId")),
      ),
    )
    .limit(1);
  if (!j) return c.json({ error: { code: "NOT_FOUND" } }, 404);
  const f = facts.parse(JSON.parse(j.facts)),
    result = evaluate(f);
  const fingerprint = await hashKey(
    JSON.stringify([c.get("userId"), j.id, f, result, j.details]),
  );
  await db
    .insert(schema.assessments)
    .values({
      id: crypto.randomUUID(),
      ownerId: c.get("userId"),
      journeyId: j.id,
      fingerprint,
      facts: JSON.stringify(f),
      result: JSON.stringify(result),
      details: j.details,
      createdAt: Date.now(),
    })
    .onConflictDoNothing();
  const [snapshot] = await db
    .select()
    .from(schema.assessments)
    .where(eq(schema.assessments.fingerprint, fingerprint))
    .limit(1);
  await db
    .update(schema.claims)
    .set({ assessmentId: snapshot.id })
    .where(eq(schema.claims.id, claim.id));
  return c.json({ assessmentId: snapshot.id, result });
});
app.get("/api/v1/claims/:id/export", async (c) => {
  const claim = await ownedClaim(c.env, c.get("userId"), c.req.param("id"));
  if (!claim || !claim.assessmentId)
    return c.json({ error: { code: "NOT_FOUND" } }, 404);
  const format = c.req.query("format") || "json";
  if (!["json", "txt", "html", "pdf", "zip"].includes(format))
    return c.json({ error: { code: "VALIDATION" } }, 400);
  const db = drizzle(c.env.DB);
  const [a] = await db
    .select()
    .from(schema.assessments)
    .where(
      and(
        eq(schema.assessments.id, claim.assessmentId),
        eq(schema.assessments.ownerId, c.get("userId")),
      ),
    )
    .limit(1);
  const [j] = await db
    .select()
    .from(schema.journeys)
    .where(
      and(
        eq(schema.journeys.id, claim.journeyId),
        eq(schema.journeys.ownerId, c.get("userId")),
      ),
    )
    .limit(1);
  if (!a || !j) return c.json({ error: { code: "NOT_FOUND" } }, 404);
  const files: { name: string; bytes: Uint8Array }[] = [];
  if (format === "zip") {
    const ids = (c.req.query("evidence") || "").split(",").filter(Boolean);
    if (
      ids.length > 10 ||
      ids.some((id) => !z.string().uuid().safeParse(id).success)
    )
      return c.json({ error: { code: "VALIDATION" } }, 400);
    for (const id of ids) {
      const [file] = await db
        .select()
        .from(schema.evidence)
        .where(
          and(
            eq(schema.evidence.id, id),
            eq(schema.evidence.ownerId, c.get("userId")),
          ),
        )
        .limit(1);
      const obj = file ? await c.env.EVIDENCE.get(file.objectKey) : null;
      if (!obj) return c.json({ error: { code: "EVIDENCE_NOT_FOUND" } }, 404);
      files.push({
        name:
          id +
          (file.contentType === "application/pdf"
            ? ".pdf"
            : file.contentType === "image/png"
              ? ".png"
              : ".jpg"),
        bytes: new Uint8Array(await obj.arrayBuffer()),
      });
    }
  }
  const expenses = await db
    .select()
    .from(schema.expenses)
    .where(
      and(
        eq(schema.expenses.journeyId, claim.journeyId),
        eq(schema.expenses.ownerId, c.get("userId")),
      ),
    );
  const events = await db
    .select()
    .from(schema.claimEvents)
    .where(eq(schema.claimEvents.claimId, claim.id));
  const blob = await exportClaim(
    {
      letter: claim.letter,
      claim: {
        status: claim.status,
        submittedAt: claim.submittedAt,
        claimedMinor: claim.claimedMinor,
        acceptedMinor: claim.acceptedMinor,
        currency: claim.currency,
        events,
      },
      expenses,
      journey: { ...JSON.parse(a.details || "{}"), facts: JSON.parse(a.facts) },
      assessment: JSON.parse(a.result),
    },
    format as "json" | "txt" | "html" | "pdf" | "zip",
    files,
  );
  return new Response(blob, {
    headers: {
      "Content-Type": blob.type,
      "Content-Disposition": 'attachment; filename="claim.' + format + '"',
      "Cache-Control": "no-store",
    },
  });
});
app.post("/api/v1/inbox/address", async (c) => {
  if (!c.env.INGEST_DOMAIN || !/^[a-z0-9.-]+$/i.test(c.env.INGEST_DOMAIN))
    return c.json({ error: { code: "INGEST_NOT_CONFIGURED" } }, 503);
  const token =
    crypto.randomUUID().replaceAll("-", "") +
    crypto.randomUUID().replaceAll("-", "");
  await drizzle(c.env.DB)
    .insert(schema.inboxAliases)
    .values({
      id: crypto.randomUUID(),
      ownerId: c.get("userId"),
      tokenHash: await hashKey(token),
    })
    .onConflictDoUpdate({
      target: schema.inboxAliases.ownerId,
      set: { tokenHash: await hashKey(token) },
    });
  return c.json({ address: token + "@" + c.env.INGEST_DOMAIN }, 201);
});
app.get("/api/v1/inbox", async (c) => {
  const items = await drizzle(c.env.DB)
    .select({
      id: schema.bookingInbox.id,
      extracted: schema.bookingInbox.extracted,
      createdAt: schema.bookingInbox.createdAt,
    })
    .from(schema.bookingInbox)
    .where(eq(schema.bookingInbox.ownerId, c.get("userId")))
    .limit(100);
  return c.json({
    items: items.map((r) => ({ ...r, extracted: JSON.parse(r.extracted) })),
  });
});
app.delete("/api/v1/inbox/:id", async (c) => {
  const rows = await drizzle(c.env.DB)
    .delete(schema.bookingInbox)
    .where(
      and(
        eq(schema.bookingInbox.id, c.req.param("id")),
        eq(schema.bookingInbox.ownerId, c.get("userId")),
      ),
    )
    .returning({ id: schema.bookingInbox.id });
  return rows.length
    ? c.json({ deleted: true })
    : c.json({ error: { code: "NOT_FOUND" } }, 404);
});
app.post("/api/v1/keys", async (c) => {
  const p = z
    .object({ label: z.string().min(1).max(80) })
    .safeParse(await c.req.json().catch(() => null));
  if (!p.success) return c.json({ error: { code: "VALIDATION" } }, 400);
  const key =
      "rw_" +
      crypto.randomUUID().replaceAll("-", "") +
      crypto.randomUUID().replaceAll("-", ""),
    id = crypto.randomUUID();
  await drizzle(c.env.DB)
    .insert(schema.apiKeys)
    .values({
      id,
      ownerId: c.get("userId"),
      hash: await hashKey(key),
      label: p.data.label,
      createdAt: Date.now(),
    });
  return c.json({ id, key }, 201);
});
app.get("/api/v1/keys", async (c) => {
  const rows = await drizzle(c.env.DB)
    .select({
      id: schema.apiKeys.id,
      label: schema.apiKeys.label,
      createdAt: schema.apiKeys.createdAt,
    })
    .from(schema.apiKeys)
    .where(eq(schema.apiKeys.ownerId, c.get("userId")));
  return c.json({ items: rows });
});
app.delete("/api/v1/keys/:id", async (c) => {
  const rows = await drizzle(c.env.DB)
    .delete(schema.apiKeys)
    .where(
      and(
        eq(schema.apiKeys.id, c.req.param("id")),
        eq(schema.apiKeys.ownerId, c.get("userId")),
      ),
    )
    .returning({ id: schema.apiKeys.id });
  return rows.length
    ? c.json({ deleted: true })
    : c.json({ error: { code: "NOT_FOUND" } }, 404);
});
app.post("/api/v1/integrations/rights/evaluate", async (c) => {
  const key = c.req.header("X-API-Key");
  if (!key || !/^rw_[a-f0-9]{64}$/.test(key))
    return c.json({ error: { code: "UNAUTHORIZED" } }, 401);
  const [row] = await drizzle(c.env.DB)
    .select({ id: schema.apiKeys.id })
    .from(schema.apiKeys)
    .where(eq(schema.apiKeys.hash, await hashKey(key)))
    .limit(1);
  if (!row) return c.json({ error: { code: "UNAUTHORIZED" } }, 401);
  const window = Math.floor(Date.now() / 60000);
  const count = await c.env.DB.prepare(
    "INSERT INTO rate_windows (key_id, window, count) VALUES (?, ?, 1) ON CONFLICT(key_id, window) DO UPDATE SET count = count + 1 RETURNING count",
  )
    .bind(row.id, window)
    .first<{ count: number }>();
  if (!count || count.count > 60)
    return c.json({ error: { code: "RATE_LIMITED" } }, 429, {
      "Retry-After": "60",
    });
  const p = facts.safeParse(await c.req.json().catch(() => null));
  return p.success
    ? c.json(evaluate(p.data))
    : c.json({ error: { code: "VALIDATION" } }, 400);
});
app.get("/api/v1/journeys", async (c) => {
  const limit = Number(c.req.query("limit") || 50),
    offset = Number(c.req.query("offset") || 0);
  if (
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 100 ||
    !Number.isInteger(offset) ||
    offset < 0
  )
    return c.json({ error: { code: "VALIDATION" } }, 400);
  const db = drizzle(c.env.DB);
  const rows = await db
    .select()
    .from(schema.journeys)
    .where(eq(schema.journeys.ownerId, c.get("userId")))
    .limit(limit)
    .offset(offset);
  return c.json({
    items: rows.map((r) => ({
      ...r,
      facts: JSON.parse(r.facts),
      details: r.details ? JSON.parse(r.details) : null,
    })),
  });
});
app.post("/api/v1/journeys", async (c) => {
  const raw: unknown = await c.req.json().catch(() => null);
  const payload =
    raw !== null && typeof raw === "object" && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};
  const p = facts.safeParse(payload?.facts ?? payload);
  const detail = journeyDetails
    .nullable()
    .optional()
    .safeParse(payload?.details);
  if (!p.success || !detail.success)
    return c.json({ error: { code: "VALIDATION" } }, 400);
  const id = crypto.randomUUID();
  await drizzle(c.env.DB)
    .insert(schema.journeys)
    .values({
      id,
      ownerId: c.get("userId"),
      facts: JSON.stringify(p.data),
      details: detail.data ? JSON.stringify(detail.data) : null,
    });
  return c.json({ id }, 201);
});
app.get("/api/v1/journeys/:id", async (c) => {
  const rows = await drizzle(c.env.DB)
    .select()
    .from(schema.journeys)
    .where(
      and(
        eq(schema.journeys.id, c.req.param("id")),
        eq(schema.journeys.ownerId, c.get("userId")),
      ),
    )
    .limit(1);
  return rows.length
    ? c.json({
        ...rows[0],
        facts: JSON.parse(rows[0].facts),
        details: rows[0].details ? JSON.parse(rows[0].details) : null,
      })
    : c.json({ error: { code: "NOT_FOUND" } }, 404);
});
async function refreshObservation(
  env: Env["Bindings"],
  j: { id: string; ownerId: string; details: string | null },
) {
  if (!j.details) return null;
  const d = journeyDetails.safeParse(JSON.parse(j.details));
  if (!d.success) return null;
  const observation = await new SeededFlightProvider().get(
    d.data.flight,
    d.data.date,
  );
  if (!observation) return null;
  await drizzle(env.DB)
    .insert(schema.observations)
    .values({
      id: crypto.randomUUID(),
      ownerId: j.ownerId,
      journeyId: j.id,
      source: observation.source,
      observedAt: observation.observedAt,
      payload: JSON.stringify(observation),
    })
    .onConflictDoNothing();
  return observation;
}
async function ownedJourney(env: Env["Bindings"], ownerId: string, id: string) {
  const [j] = await drizzle(env.DB)
    .select()
    .from(schema.journeys)
    .where(
      and(eq(schema.journeys.id, id), eq(schema.journeys.ownerId, ownerId)),
    )
    .limit(1);
  return j;
}
app.get("/api/v1/journeys/:id/expenses", async (c) => {
  const id = c.req.param("id"),
    owner = c.get("userId");
  if (!(await ownedJourney(c.env, owner, id)))
    return c.json({ error: { code: "NOT_FOUND" } }, 404);
  const items = await drizzle(c.env.DB)
    .select()
    .from(schema.expenses)
    .where(
      and(
        eq(schema.expenses.journeyId, id),
        eq(schema.expenses.ownerId, owner),
      ),
    );
  return c.json({ items });
});
app.post("/api/v1/journeys/:id/expenses", async (c) => {
  const id = c.req.param("id"),
    owner = c.get("userId");
  if (!(await ownedJourney(c.env, owner, id)))
    return c.json({ error: { code: "NOT_FOUND" } }, 404);
  const p = z
    .object({
      category: z.enum([
        "Meals",
        "Accommodation",
        "Ground transportation",
        "Alternative transport",
        "Other",
      ]),
      amountMinor: z.number().int().positive(),
      currency: z.string().regex(/^[A-Z]{3}$/),
      date: z.iso.date(),
      status: z.enum(["Recorded", "Submitted", "Approved", "Paid", "Rejected"]),
      reason: z.string().min(1).max(1000),
      receiptId: z.string().uuid().nullable().optional(),
    })
    .safeParse(await c.req.json().catch(() => null));
  if (!p.success) return c.json({ error: { code: "VALIDATION" } }, 400);
  if (p.data.receiptId) {
    const [file] = await drizzle(c.env.DB)
      .select({ id: schema.evidence.id })
      .from(schema.evidence)
      .where(
        and(
          eq(schema.evidence.id, p.data.receiptId),
          eq(schema.evidence.ownerId, owner),
        ),
      )
      .limit(1);
    if (!file) return c.json({ error: { code: "EVIDENCE_NOT_FOUND" } }, 404);
  }
  const expenseId = crypto.randomUUID();
  await drizzle(c.env.DB)
    .insert(schema.expenses)
    .values({ id: expenseId, ownerId: owner, journeyId: id, ...p.data });
  return c.json({ id: expenseId }, 201);
});
app.post("/api/v1/journeys/:id/refresh", async (c) => {
  const [j] = await drizzle(c.env.DB)
    .select()
    .from(schema.journeys)
    .where(
      and(
        eq(schema.journeys.id, c.req.param("id")),
        eq(schema.journeys.ownerId, c.get("userId")),
      ),
    )
    .limit(1);
  if (!j) return c.json({ error: { code: "NOT_FOUND" } }, 404);
  return c.json({
    observation: await refreshObservation(c.env, j),
    note: "Only the configured synthetic provider is available.",
  });
});
app.get("/api/v1/journeys/:id/observations", async (c) => {
  const items = await drizzle(c.env.DB)
    .select()
    .from(schema.observations)
    .where(
      and(
        eq(schema.observations.journeyId, c.req.param("id")),
        eq(schema.observations.ownerId, c.get("userId")),
      ),
    );
  return c.json({ items: items.map((r) => JSON.parse(r.payload)) });
});
app.patch("/api/v1/journeys/:id", async (c) => {
  const raw: unknown = await c.req.json().catch(() => null);
  const payload =
    raw !== null && typeof raw === "object" && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};
  const p = facts.safeParse(payload?.facts ?? payload);
  const detail = journeyDetails
    .nullable()
    .optional()
    .safeParse(payload?.details);
  if (!p.success || !detail.success)
    return c.json({ error: { code: "VALIDATION" } }, 400);
  const rows = await drizzle(c.env.DB)
    .update(schema.journeys)
    .set({
      facts: JSON.stringify(p.data),
      ...(detail.data !== undefined
        ? { details: detail.data ? JSON.stringify(detail.data) : null }
        : {}),
    })
    .where(
      and(
        eq(schema.journeys.id, c.req.param("id")),
        eq(schema.journeys.ownerId, c.get("userId")),
      ),
    )
    .returning({ id: schema.journeys.id });
  return rows.length
    ? c.json({ id: rows[0].id })
    : c.json({ error: { code: "NOT_FOUND" } }, 404);
});
app.delete("/api/v1/journeys/:id", async (c) => {
  const [linked] = await drizzle(c.env.DB)
    .select({ id: schema.claims.id })
    .from(schema.claims)
    .where(
      and(
        eq(schema.claims.journeyId, c.req.param("id")),
        eq(schema.claims.ownerId, c.get("userId")),
      ),
    )
    .limit(1);
  if (linked) return c.json({ error: { code: "JOURNEY_HAS_CLAIMS" } }, 409);
  await drizzle(c.env.DB)
    .delete(schema.expenses)
    .where(
      and(
        eq(schema.expenses.journeyId, c.req.param("id")),
        eq(schema.expenses.ownerId, c.get("userId")),
      ),
    );
  await drizzle(c.env.DB)
    .delete(schema.observations)
    .where(
      and(
        eq(schema.observations.journeyId, c.req.param("id")),
        eq(schema.observations.ownerId, c.get("userId")),
      ),
    );
  const rows = await drizzle(c.env.DB)
    .delete(schema.journeys)
    .where(
      and(
        eq(schema.journeys.id, c.req.param("id")),
        eq(schema.journeys.ownerId, c.get("userId")),
      ),
    )
    .returning({ id: schema.journeys.id });
  return rows.length
    ? c.json({ deleted: true })
    : c.json({ error: { code: "NOT_FOUND" } }, 404);
});
app.post("/api/v1/evidence", async (c) => {
  const contentType = c.req.header("content-type")?.split(";")[0] || "";
  if (!["application/pdf", "image/png", "image/jpeg"].includes(contentType))
    return c.json({ error: { code: "UNSUPPORTED_TYPE" } }, 415);
  const length = Number(c.req.header("content-length"));
  if (!length || length > 5_000_000)
    return c.json({ error: { code: "SIZE_LIMIT" } }, 413);
  const bytes = await c.req.arrayBuffer();
  if (bytes.byteLength !== length || bytes.byteLength > 5_000_000)
    return c.json({ error: { code: "SIZE_LIMIT" } }, 413);
  const head = new Uint8Array(bytes.slice(0, 8));
  const valid =
    contentType === "application/pdf"
      ? String.fromCharCode(...head).startsWith("%PDF-")
      : contentType === "image/png"
        ? head[0] === 137 && head[1] === 80 && head[2] === 78 && head[3] === 71
        : head[0] === 255 && head[1] === 216 && head[2] === 255;
  if (!valid) return c.json({ error: { code: "INVALID_FILE" } }, 400);
  const id = crypto.randomUUID(),
    objectKey = crypto.randomUUID();
  await c.env.EVIDENCE.put(objectKey, bytes, { httpMetadata: { contentType } });
  await drizzle(c.env.DB)
    .insert(schema.evidence)
    .values({ id, objectKey, contentType, ownerId: c.get("userId") });
  return c.json({ id }, 201);
});
app.get("/api/v1/evidence", async (c) => {
  const rows = await drizzle(c.env.DB)
    .select({
      id: schema.evidence.id,
      contentType: schema.evidence.contentType,
    })
    .from(schema.evidence)
    .where(eq(schema.evidence.ownerId, c.get("userId")))
    .limit(100);
  return c.json({ items: rows });
});
app.get("/api/v1/evidence/:id", async (c) => {
  const [row] = await drizzle(c.env.DB)
    .select()
    .from(schema.evidence)
    .where(
      and(
        eq(schema.evidence.id, c.req.param("id")),
        eq(schema.evidence.ownerId, c.get("userId")),
      ),
    )
    .limit(1);
  const obj = row ? await c.env.EVIDENCE.get(row.objectKey) : null;
  if (!obj) return c.json({ error: { code: "NOT_FOUND" } }, 404);
  return new Response(obj.body as unknown as BodyInit, {
    headers: {
      "Content-Type": row.contentType,
      "Content-Disposition": "attachment",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
});
app.delete("/api/v1/evidence/:id", async (c) => {
  const [row] = await drizzle(c.env.DB)
    .select()
    .from(schema.evidence)
    .where(
      and(
        eq(schema.evidence.id, c.req.param("id")),
        eq(schema.evidence.ownerId, c.get("userId")),
      ),
    )
    .limit(1);
  if (!row) return c.json({ error: { code: "NOT_FOUND" } }, 404);
  const [linked] = await drizzle(c.env.DB)
    .select({ id: schema.expenses.id })
    .from(schema.expenses)
    .where(eq(schema.expenses.receiptId, row.id))
    .limit(1);
  if (linked) return c.json({ error: { code: "EVIDENCE_IN_USE" } }, 409);
  await c.env.EVIDENCE.delete(row.objectKey);
  await drizzle(c.env.DB)
    .delete(schema.evidence)
    .where(eq(schema.evidence.id, row.id));
  return c.json({ deleted: true });
});
app.get("/api/v1/notifications", async (c) => {
  const items = await drizzle(c.env.DB)
    .select()
    .from(schema.notifications)
    .where(eq(schema.notifications.ownerId, c.get("userId")))
    .limit(100);
  return c.json({ items });
});
app.patch("/api/v1/notifications/:id", async (c) => {
  const rows = await drizzle(c.env.DB)
    .update(schema.notifications)
    .set({ read: true })
    .where(
      and(
        eq(schema.notifications.id, c.req.param("id")),
        eq(schema.notifications.ownerId, c.get("userId")),
      ),
    )
    .returning({ id: schema.notifications.id });
  return rows.length
    ? c.json({ read: true })
    : c.json({ error: { code: "NOT_FOUND" } }, 404);
});
app.get("/api/v1/reminders", async (c) => {
  const rows = await drizzle(c.env.DB)
    .select()
    .from(schema.reminders)
    .where(eq(schema.reminders.ownerId, c.get("userId")))
    .limit(100);
  return c.json({ items: rows });
});
app.post("/api/v1/reminders", async (c) => {
  const p = z
    .object({
      dueAt: z.number().int().positive(),
      title: z.string().min(1).max(120).default("Reminder"),
    })
    .safeParse(await c.req.json().catch(() => null));
  if (!p.success) return c.json({ error: { code: "VALIDATION" } }, 400);
  const id = crypto.randomUUID();
  await drizzle(c.env.DB)
    .insert(schema.reminders)
    .values({
      id,
      ownerId: c.get("userId"),
      dueAt: p.data.dueAt,
      title: p.data.title,
    });
  return c.json({ id }, 201);
});
app.openAPIRegistry.registerComponent("securitySchemes", "apiKey", {
  type: "apiKey",
  in: "header",
  name: "X-API-Key",
});
app.openAPIRegistry.registerComponent("securitySchemes", "session", {
  type: "apiKey",
  in: "cookie",
  name: "better-auth.session_token",
});
const documented = [
  ["get", "/api/v1/airports", "Search airports", false],
  ["get", "/api/v1/airlines", "Search airline reference data", false],
  [
    "get",
    "/api/v1/airlines/dataset",
    "Download licensed airline database",
    false,
  ],
  [
    "post",
    "/api/v1/bookings/import",
    "Extract booking fields for review",
    false,
  ],
  ["get", "/api/v1/regulations", "Search regulatory provisions", false],
  ["get", "/api/v1/demo/flight", "Synthetic flight observation", false],
  ["post", "/api/v1/vouchers/evaluate", "Review voucher risks", false],
  ["post", "/api/v1/rights/us-refund", "Screen US refund facts", false],
  ["post", "/api/v1/rights/jurisdiction", "Screen jurisdiction facts", false],
  [
    "post",
    "/api/v1/integrations/rights/evaluate",
    "Evaluate with integration key",
    true,
  ],
  ["get", "/api/v1/journeys", "List owned journeys", true],
  ["post", "/api/v1/journeys", "Create owned journey", true],
  ["get", "/api/v1/journeys/{id}", "Get owned journey", true],
  ["patch", "/api/v1/journeys/{id}", "Update owned journey", true],
  ["get", "/api/v1/journeys/{id}/expenses", "List journey expenses", true],
  ["post", "/api/v1/journeys/{id}/expenses", "Record journey expense", true],
  [
    "post",
    "/api/v1/journeys/{id}/refresh",
    "Refresh provider observation",
    true,
  ],
  [
    "get",
    "/api/v1/journeys/{id}/observations",
    "Read flight observations",
    true,
  ],
  ["delete", "/api/v1/journeys/{id}", "Delete unclaimed journey", true],
  ["post", "/api/v1/claims", "Create or retrieve claim", true],
  ["get", "/api/v1/claims/{id}", "Read owned claim", true],
  ["patch", "/api/v1/claims/{id}", "Update claim", true],
  [
    "post",
    "/api/v1/claims/{id}/generate",
    "Generate immutable assessment snapshot",
    true,
  ],
  ["get", "/api/v1/claims/{id}/export", "Export generated claim", true],
  ["get", "/api/v1/evidence", "List private evidence", true],
  ["post", "/api/v1/evidence", "Upload PDF, PNG or JPEG up to 5 MB", true],
  ["get", "/api/v1/evidence/{id}", "Download private evidence", true],
  ["delete", "/api/v1/evidence/{id}", "Delete private evidence", true],
  ["get", "/api/v1/reminders", "List reminders", true],
  ["post", "/api/v1/reminders", "Create reminder", true],
  ["get", "/api/v1/notifications", "List notifications", true],
  ["patch", "/api/v1/notifications/{id}", "Mark notification read", true],
  ["get", "/api/v1/keys", "List integration keys", true],
  ["post", "/api/v1/keys", "Create integration key", true],
  ["delete", "/api/v1/keys/{id}", "Revoke integration key", true],
  ["post", "/api/v1/inbox/address", "Rotate ingestion address", true],
  ["get", "/api/v1/inbox", "List extracted bookings", true],
  ["delete", "/api/v1/inbox/{id}", "Delete extracted booking", true],
  ["get", "/api/v1/account/export", "Export account metadata", true],
] as const;
for (const [method, path, summary, protectedRoute] of documented) {
  const hasId = path.includes("{id}");
  app.openAPIRegistry.registerPath(
    createRoute({
      method,
      path,
      summary,
      ...(hasId ? { request: { params: z.object({ id: z.string() }) } } : {}),
      ...(protectedRoute
        ? {
            security:
              summary === "Evaluate with integration key"
                ? [{ apiKey: [] }]
                : [{ session: [] }],
          }
        : {}),
      responses: {
        200: { description: "Successful response" },
        201: { description: "Created where applicable" },
        400: { description: "Invalid request" },
        401: { description: "Authentication required" },
        404: { description: "Resource not found" },
      },
    }),
  );
}
app.onError((_, c) => c.json({ error: { code: "INTERNAL" } }, 500));
export default {
  fetch: app.fetch,
  async email(message: ForwardableEmailMessage, env: Env["Bindings"]) {
    const [token, domain] = message.to.toLowerCase().split("@");
    if (
      !env.INGEST_DOMAIN ||
      domain !== env.INGEST_DOMAIN.toLowerCase() ||
      !/^[a-f0-9]{64}$/.test(token) ||
      message.rawSize > 5_000_000
    ) {
      message.setReject("Invalid recipient or message size");
      return;
    }
    const [alias] = await drizzle(env.DB)
      .select()
      .from(schema.inboxAliases)
      .where(eq(schema.inboxAliases.tokenHash, await hashKey(token)))
      .limit(1);
    if (!alias) {
      message.setReject("Unknown recipient");
      return;
    }
    const parsed = await new PostalMime().parse(
      await new Response(
        message.raw as unknown as ReadableStream,
      ).arrayBuffer(),
    );
    const extracted = parseBooking((parsed.text || "").slice(0, 10000));
    const digest = await hashKey(alias.id + JSON.stringify(extracted));
    await drizzle(env.DB)
      .insert(schema.bookingInbox)
      .values({
        id: crypto.randomUUID(),
        ownerId: alias.ownerId,
        digest,
        extracted: JSON.stringify(extracted),
        createdAt: Date.now(),
      })
      .onConflictDoNothing();
  },
  async scheduled(_event: ScheduledController, env: Env["Bindings"]) {
    const journeys = await drizzle(env.DB)
      .select()
      .from(schema.journeys)
      .limit(100);
    for (const j of journeys) await refreshObservation(env, j);
    const result = await env.DB.prepare(
      "SELECT id FROM reminders WHERE notified = 0 AND due_at <= ? LIMIT 100",
    )
      .bind(Date.now())
      .all<{ id: string }>();
    await env.DB.prepare("DELETE FROM rate_windows WHERE window < ?")
      .bind(Math.floor(Date.now() / 60000) - 60)
      .run();
    if (result.results.length)
      await env.JOBS.sendBatch(
        result.results.map((r) => ({ body: { id: r.id } })),
      );
  },
  async queue(batch: MessageBatch<{ id: string }>, env: Env["Bindings"]) {
    for (const message of batch.messages) {
      await env.DB.batch([
        env.DB.prepare(
          "INSERT OR IGNORE INTO notifications (id, owner_id, reminder_id, created_at, read) SELECT ?, owner_id, id, ?, 0 FROM reminders WHERE id = ? AND notified = 0",
        ).bind(crypto.randomUUID(), Date.now(), message.body.id),
        env.DB.prepare(
          "UPDATE reminders SET notified = 1 WHERE id = ? AND notified = 0",
        ).bind(message.body.id),
      ]);
      message.ack();
    }
  },
};
