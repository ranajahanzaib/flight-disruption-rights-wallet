import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { JourneyDetails } from "@wallet/contracts";
import type { Facts } from "@wallet/rights-engine";
import React, { useState } from "react";
import { saveBlob } from "./claim-workspace";
import { InboxAddress } from "./inbox";
type Journey = JourneyDetails & { id: string; facts: Facts };
type Session = { user: { id: string; email: string; name: string } } | null;
async function request(path: string, init?: RequestInit) {
  const r = await fetch("/api" + path, { credentials: "same-origin", ...init });
  if (!r.ok)
    throw new Error(
      r.status === 503
        ? "Account service is not configured."
        : r.status === 401
          ? "Sign in to continue."
          : "Request failed (" + r.status + ").",
    );
  return r.json();
}
export function Account({
  journeys,
  importJourneys,
}: {
  journeys: Journey[];
  importJourneys: (j: Journey[]) => void;
}) {
  const client = useQueryClient();
  const session = useQuery<Session>({
    queryKey: ["session"],
    queryFn: () => request("/auth/get-session"),
    retry: false,
  });
  const [mode, setMode] = useState<"signin" | "signup">("signin"),
    [message, setMessage] = useState("");
  async function run(fn: () => Promise<void>) {
    try {
      setMessage("Working…");
      await fn();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Request failed.");
    }
  }
  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    void run(async () => {
      await request(
        "/auth/" + (mode === "signup" ? "sign-up/email" : "sign-in/email"),
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: d.get("email"),
            password: d.get("password"),
            ...(mode === "signup" ? { name: d.get("name") } : {}),
          }),
        },
      );
      await client.invalidateQueries({ queryKey: ["session"] });
      setMessage("Signed in.");
    });
  }
  async function upload() {
    for (const j of journeys) {
      const key = "wallet-remote-" + session.data!.user.id + "-" + j.id;
      const remote = localStorage.getItem(key);
      const body = JSON.stringify({
        facts: j.facts,
        details: {
          from: j.from,
          to: j.to,
          flight: j.flight,
          date: j.date,
          segments: j.segments,
          passengers: j.passengers,
          bookingReference: j.bookingReference,
        },
      });
      const r = await request("/v1/journeys" + (remote ? "/" + remote : ""), {
        method: remote ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body,
      });
      localStorage.setItem(key, remote || r.id);
    }
    setMessage("Journeys saved to your account.");
  }
  async function download() {
    const data = await request("/v1/journeys");
    const list: Journey[] = data.items
      .filter((r: { details: unknown }) => r.details)
      .map(
        (r: {
          id: string;
          details: Omit<Journey, "id" | "facts">;
          facts: Facts;
        }) => {
          const key = "wallet-remote-" + session.data!.user.id + "-" + r.id;
          const id = "remote-" + r.id;
          localStorage.setItem(key, r.id);
          localStorage.setItem(
            "wallet-remote-" + session.data!.user.id + "-" + id,
            r.id,
          );
          return { id, ...r.details, facts: r.facts };
        },
      );
    importJourneys(list);
    setMessage("Account journeys imported.");
  }
  return (
    <section className="panel">
      <div className="eyebrow">ACCOUNT</div>
      <h2>Account and synchronization</h2>
      {session.isPending ? (
        <p>Checking account…</p>
      ) : session.isError ? (
        <p role="alert">
          Account service unavailable. Start the configured Worker.
        </p>
      ) : session.data ? (
        <>
          <p>Signed in as {session.data.user.email}</p>
          <div className="actions">
            <button className="outline" onClick={() => void run(upload)}>
              Save local journeys to account
            </button>
            <button
              className="outline"
              onClick={() =>
                void run(async () => {
                  const r = await fetch("/api/v1/account/export");
                  if (!r.ok) throw Error("Export failed.");
                  saveBlob("account-export.json", await r.blob());
                  setMessage(
                    "Account metadata exported. Download evidence files separately.",
                  );
                })
              }
            >
              Export account data
            </button>
            <button className="outline" onClick={() => void run(download)}>
              Import account journeys
            </button>
            <button
              className="outline"
              onClick={() =>
                void run(async () => {
                  await request("/auth/sign-out", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: "{}",
                  });
                  await client.invalidateQueries({ queryKey: ["session"] });
                  setMessage("Signed out.");
                })
              }
            >
              Sign out
            </button>
          </div>
        </>
      ) : (
        <>
          <form className="fields" onSubmit={submit}>
            {mode === "signup" && (
              <label>
                Name
                <input name="name" required autoComplete="name" />
              </label>
            )}
            <label>
              Email
              <input name="email" type="email" required autoComplete="email" />
            </label>
            <label>
              Password
              <input
                name="password"
                type="password"
                minLength={8}
                required
                autoComplete={
                  mode === "signup" ? "new-password" : "current-password"
                }
              />
            </label>
            <button className="primary">
              {mode === "signup" ? "Create account" : "Sign in"}
            </button>
          </form>
          <button
            className="textbtn"
            onClick={() => setMode(mode === "signin" ? "signup" : "signin")}
          >
            {mode === "signin" ? "Create an account" : "Use existing account"}
          </button>
        </>
      )}
      {session.data && (
        <details>
          <summary>Delete account</summary>
          <p>
            Permanently removes account data and private files. Local browser
            copies remain.
          </p>
          <form
            className="fields"
            onSubmit={(e) => {
              e.preventDefault();
              const f = e.currentTarget,
                password = new FormData(f).get("password");
              if (
                !confirm(
                  "Permanently delete this account and all its private data?",
                )
              )
                return;
              void run(async () => {
                await request("/auth/delete-user", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ password }),
                });
                f.reset();
                await client.invalidateQueries({ queryKey: ["session"] });
                setMessage("Account deleted. Local browser copies remain.");
              });
            }}
          >
            <label>
              Current password
              <input
                name="password"
                type="password"
                autoComplete="current-password"
                required
              />
            </label>
            <button className="outline">Delete account permanently</button>
          </form>
        </details>
      )}
      <p role="status">{message}</p>
      {session.data && <InboxAddress />}
    </section>
  );
}
export function EvidenceFiles() {
  const files = useQuery<{ items: { id: string; contentType: string }[] }>({
    queryKey: ["evidence"],
    queryFn: () => request("/v1/evidence"),
    retry: false,
  });
  const client = useQueryClient();
  const [message, setMessage] = useState("");
  async function upload(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const file = new FormData(e.currentTarget).get("file");
    if (!(file instanceof File) || !file.size || file.size > 5_000_000) {
      setMessage("Choose a PDF, PNG or JPEG under 5 MB.");
      return;
    }
    try {
      await request("/v1/evidence", {
        method: "POST",
        headers: { "Content-Type": file.type },
        body: file,
      });
      await client.invalidateQueries({ queryKey: ["evidence"] });
      setMessage("File uploaded.");
    } catch (err) {
      setMessage(String(err));
    }
  }
  return (
    <section className="panel">
      <h2>Private evidence files</h2>
      {files.isError ? (
        <p>
          Sign in through Settings and start the Worker to access private files.
        </p>
      ) : (
        <>
          <form className="fields" onSubmit={upload}>
            <label>
              Evidence file
              <input
                type="file"
                name="file"
                accept="application/pdf,image/png,image/jpeg"
                required
              />
            </label>
            <button className="primary">Upload file</button>
          </form>
          {files.data?.items.map((f) => (
            <div className="journey" key={f.id}>
              <span>
                {f.contentType} · {f.id.slice(0, 8)}
              </span>
              <a href={"/api/v1/evidence/" + f.id}>Download</a>
              <button
                className="textbtn"
                onClick={async () => {
                  if (!confirm("Permanently delete this file?")) return;
                  try {
                    await request("/v1/evidence/" + f.id, { method: "DELETE" });
                    await client.invalidateQueries({ queryKey: ["evidence"] });
                  } catch (e) {
                    setMessage(String(e));
                  }
                }}
              >
                Delete
              </button>
            </div>
          ))}
        </>
      )}
      <p role="status">{message}</p>
    </section>
  );
}
