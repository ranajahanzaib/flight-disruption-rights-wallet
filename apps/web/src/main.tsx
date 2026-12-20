import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import { tableFeatures, useTable } from "@tanstack/react-table";
import { parseBooking } from "@wallet/booking-parser";
import { localPorts } from "@wallet/config";
import type { JourneyDetails } from "@wallet/contracts";
import { evaluate, type Facts } from "@wallet/rights-engine";
import { Button } from "@wallet/ui";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  BookOpen,
  Calculator,
  CalendarDays,
  ChevronRight,
  Clock,
  Code2,
  Files,
  LayoutDashboard,
  Menu,
  Navigation,
  Plane,
  Plus,
  Receipt,
  Settings,
  ShieldCheck,
  Wallet,
  X,
} from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import React, { lazy, Suspense, useState } from "react";
import { createRoot } from "react-dom/client";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Account, EvidenceFiles } from "./account";
import { ApiKeys } from "./api-keys";
import { AssessmentForm } from "./assessment-form";
import { Assistance, Decisions } from "./assistance";
import { ClaimWorkspace } from "./claim-workspace";
import { FlightMonitor } from "./flight-monitor";
import { InboxPicker } from "./inbox";
import { JourneyEditor } from "./journey-editor";
import { Deadlines, Expenses } from "./records";
import { Regulations } from "./regulations";
import { Scenarios } from "./scenarios";
import "./style.css";
const RouteMap = lazy(() => import("./route-map"));
type Journey = JourneyDetails & { id: string; facts: Facts };
const base: Facts = {
  distanceKm: 1320,
  arrivalDelay: 205,
  departureDelay: 190,
  regime: "EU",
  cause: "ordinary",
  disruption: "delay",
  noticeDays: null,
  passengers: 1,
  settled: false,
  passengerQualified: true,
  singleTicket: true,
  date: "2026-12-19",
};
const seed: Journey[] = [
  {
    id: "1",
    from: "LHR",
    to: "MAD",
    flight: "BA 464",
    date: "2026-12-19",
    facts: { ...base, regime: "UK" },
  },
  {
    id: "2",
    from: "CDG",
    to: "FCO",
    flight: "AF 1204",
    date: "2026-12-17",
    facts: { ...base, cause: "unknown" },
  },
];
const nav = [
  ["Overview", LayoutDashboard],
  ["My journeys", Plane],
  ["Rights calculator", Calculator],
  ["Claims", Files],
  ["Evidence wallet", Wallet],
  ["Expenses", Receipt],
  ["Deadlines", CalendarDays],
  ["Regulations", BookOpen],
  ["API", Code2],
  ["Settings", Settings],
  ["Airport assistance", ShieldCheck],
  ["Decision workbench", Wallet],
  ["Demo scenarios", Files],
] as const;
function App() {
  const [items, setItems] = useState<Journey[]>(
    () => JSON.parse(localStorage.getItem("wallet-journeys") || "null") || seed,
  );
  const [page, setPage] = useState("Overview"),
    [selected, setSelected] = useState("1"),
    [modal, setModal] = useState(false),
    [collapsed, setCollapsed] = useState(false),
    [mobile, setMobile] = useState(false);
  const reduced = useReducedMotion();
  const claims = items.map((j) => ({
    journey: j,
    claim: JSON.parse(
      localStorage.getItem("wallet-claim-" + j.id) || "null",
    ) as { status: string } | null,
  }));
  const pending = claims.filter(
    (x) =>
      x.claim && !["Draft", "Resolved", "Rejected"].includes(x.claim.status),
  );
  const upcoming = items
    .flatMap((j) =>
      (
        JSON.parse(
          localStorage.getItem("wallet-deadlines-" + j.id) || "[]",
        ) as { id: string; title: string; date: string }[]
      ).map((d) => ({ ...d, flight: j.flight })),
    )
    .filter((d) => d.date >= new Date().toISOString().slice(0, 10))
    .sort((a, b) => a.date.localeCompare(b.date));
  const current = items.find((x) => x.id === selected) || items[0];
  const result = current ? evaluate(current.facts) : null;
  function save(list: Journey[]) {
    setItems(list);
    localStorage.setItem("wallet-journeys", JSON.stringify(list));
  }
  function navigate(p: string) {
    setPage(p);
    setMobile(false);
  }
  function add(d: FormData) {
    const j: Journey = {
      id: crypto.randomUUID(),
      from: String(d.get("from")).toUpperCase(),
      to: String(d.get("to")).toUpperCase(),
      flight: String(d.get("flight")),
      date: String(d.get("date")),
      facts: {
        ...base,
        date: String(d.get("date")),
        distanceKm: Number(d.get("distance")),
        regime: d.get("regime") as Facts["regime"],
        arrivalDelay: Number(d.get("delay")),
        departureDelay: null,
        passengerQualified: null,
        singleTicket: null,
        settled: null,
        cause: "unknown",
      },
    };
    save([j, ...items]);
    setSelected(j.id);
    setModal(false);
    navigate("My journeys");
  }
  const money = (n: number, c: string) =>
    new Intl.NumberFormat("en-GB", {
      style: "currency",
      currency: c,
      maximumFractionDigits: 0,
    }).format(n / 100);
  return (
    <div className={"shell " + (collapsed ? "collapsed" : "")}>
      <aside className={mobile ? "sidebar open" : "sidebar"}>
        <div className="brand">
          <div className="mark">
            <Navigation size={23} />
          </div>
          <div className="brandtext">
            Rights Wallet<small>AVIATION PLATFORM</small>
          </div>
        </div>
        <div className="navlabel">WORKSPACE</div>
        <nav>
          {nav.map(([label, Icon], i) => (
            <React.Fragment key={label}>
              {i === 7 && <div className="navlabel second">REFERENCE</div>}
              <button
                title={label}
                className={page === label ? "nav active" : "nav"}
                onClick={() => navigate(label)}
              >
                <Icon size={19} />
                <span>{label}</span>
              </button>
            </React.Fragment>
          ))}
        </nav>
        <div className="sidebottom">
          <div className="avatar">DW</div>
          <div className="brandtext">
            Demo workspace<small>Local session</small>
          </div>
          <button
            className="icon"
            aria-label="Collapse sidebar"
            onClick={() => setCollapsed(!collapsed)}
          >
            <ChevronRight size={17} />
          </button>
        </div>
      </aside>
      <main>
        <header>
          <button
            className="icon mobilemenu"
            onClick={() => setMobile(!mobile)}
            aria-label="Open navigation"
          >
            <Menu />
          </button>
          <span>Workspace</span>
          <ChevronRight size={14} />
          <strong>{page}</strong>
          <div className="headright">
            <button
              className="textbtn"
              onClick={() => navigate("Airport assistance")}
            >
              Airport help
            </button>
            <span className="demo">
              <i /> Synthetic demo workspace
            </span>
            <div className="avatar">DW</div>
          </div>
        </header>
        <motion.div
          className="content"
          initial={false}
          animate={{ opacity: 1 }}
          transition={{ duration: reduced ? 0 : 0.15 }}
        >
          <div className="titlebar">
            <div>
              <div className="eyebrow">
                <span className="line" /> PASSENGER OPERATIONS
              </div>
              <h1>{page === "Overview" ? "Journey overview" : page}</h1>
              <p>
                {page === "Overview"
                  ? "Your journeys, rights and claims at a glance."
                  : "Manage your passenger rights workspace."}
              </p>
            </div>
            <Button onClick={() => setModal(true)}>
              <Plus size={18} /> Add journey
            </Button>
          </div>
          {page === "Overview" && (
            <>
              <div className="stats">
                {[
                  [
                    "Tracked journeys",
                    String(items.length),
                    Plane,
                    "In your workspace",
                  ],
                  [
                    "Disruptions",
                    String(items.length),
                    Activity,
                    "Recorded disruptions",
                  ],
                  [
                    "Potential compensation",
                    result && result.amountMinor
                      ? money(result.amountMinor, result.currency)
                      : "—",
                    Wallet,
                    "Selected journey estimate",
                  ],
                  [
                    "Pending claims",
                    String(pending.length),
                    Files,
                    "In claim pipeline",
                  ],
                ].map(([label, value, Icon, sub]) => {
                  const I = Icon as typeof Plane;
                  return (
                    <div className="stat" key={String(label)}>
                      <div className="statlabel">
                        <I size={18} />
                        {String(label)}
                      </div>
                      <div className="statvalue">{String(value)}</div>
                      <small>{String(sub)}</small>
                    </div>
                  );
                })}
              </div>
              <div className="grid">
                <section className="panel routepanel">
                  <div className="panelhead">
                    <div>
                      <div className="eyebrow">JOURNEY MONITOR</div>
                      <h2>Selected journey</h2>
                    </div>
                    <select
                      aria-label="Select journey"
                      value={current?.id || ""}
                      onChange={(e) => setSelected(e.target.value)}
                    >
                      {items.map((j) => (
                        <option key={j.id} value={j.id}>
                          {j.flight}
                        </option>
                      ))}
                    </select>
                  </div>
                  {current && (
                    <>
                      <div className="route">
                        <div>
                          <small>ORIGIN</small>
                          <b>{current.from}</b>
                        </div>
                        <div className="flightline">
                          <Plane size={19} />
                        </div>
                        <div>
                          <small>DESTINATION</small>
                          <b>{current.to}</b>
                        </div>
                      </div>
                      <div className="routefoot">
                        <span>
                          <Plane size={15} /> {current.flight}
                        </span>
                        <span>
                          <CalendarDays size={15} /> {current.date}
                        </span>
                        <span className="pill amber">
                          <Clock size={14} /> Disrupted
                        </span>
                      </div>
                      <button
                        className="textbtn"
                        onClick={() => navigate("My journeys")}
                      >
                        View journey workspace <ArrowUpRight size={16} />
                      </button>
                    </>
                  )}
                </section>
                <section className="panel assessment">
                  <div className="eyebrow">RIGHTS ENGINE</div>
                  <h2>Assessment snapshot</h2>
                  <div className="ring">
                    <ShieldCheck size={31} />
                  </div>
                  <div className="assessmenttext">
                    <span
                      className={
                        "pill " +
                        (result?.state === "Potentially eligible"
                          ? "green"
                          : "amber")
                      }
                    >
                      {result?.state || "No assessment"}
                    </span>
                    <p>{current?.facts.regime}261 · Based on recorded facts</p>
                  </div>
                  <button
                    className="outline"
                    onClick={() => navigate("Rights calculator")}
                  >
                    Inspect calculation <ChevronRight size={16} />
                  </button>
                </section>
              </div>
              <div className="grid">
                <section className="panel">
                  <div className="eyebrow">CLAIMS PIPELINE</div>
                  <h2>Claim activity</h2>
                  {pending.length ? (
                    pending.map((x) => (
                      <p key={x.journey.id}>
                        {x.journey.flight} · {x.claim?.status}
                      </p>
                    ))
                  ) : (
                    <p>No pending claims recorded.</p>
                  )}
                  <button
                    className="textbtn"
                    onClick={() => navigate("Claims")}
                  >
                    Open claims →
                  </button>
                </section>
                <section className="panel">
                  <div className="eyebrow">UPCOMING</div>
                  <h2>Deadlines</h2>
                  {upcoming.length ? (
                    upcoming.slice(0, 3).map((d) => (
                      <p key={d.id}>
                        {d.date} · {d.title} · {d.flight}
                      </p>
                    ))
                  ) : (
                    <p>No upcoming reminders recorded.</p>
                  )}
                  <button
                    className="textbtn"
                    onClick={() => navigate("Deadlines")}
                  >
                    Open calendar →
                  </button>
                </section>
              </div>
              <section className="panel listpanel">
                <div className="panelhead">
                  <div>
                    <div className="eyebrow">ACTIVITY FEED</div>
                    <h2>Recent journeys</h2>
                  </div>
                  <button
                    className="textbtn"
                    onClick={() => navigate("My journeys")}
                  >
                    View all <ArrowUpRight size={16} />
                  </button>
                </div>
                <JourneyList
                  items={items}
                  open={(j) => {
                    setSelected(j.id);
                    navigate("My journeys");
                  }}
                />
              </section>
            </>
          )}
          {page === "My journeys" && (
            <section className="panel">
              <h2>Journey workspace</h2>
              <JourneyList items={items} open={(j) => setSelected(j.id)} />
              {current && (
                <>
                  <h3>
                    {current.from} → {current.to} · {current.flight}
                  </h3>
                  <Suspense fallback={<p>Loading route map…</p>}>
                    <RouteMap from={current.from} to={current.to} />
                  </Suspense>
                  <p>
                    {result?.state} ·{" "}
                    {result && money(result.amountMinor, result.currency)}
                  </p>
                  <button
                    className="outline"
                    onClick={() => navigate("Rights calculator")}
                  >
                    Edit assessment facts
                  </button>
                  <FlightMonitor
                    key={"monitor-" + current.id}
                    journey={current}
                  />
                  <JourneyEditor
                    key={"editor-" + current.id}
                    journey={current}
                    save={(updated) =>
                      save(
                        items.map((j) =>
                          j.id === current.id
                            ? {
                                ...j,
                                ...updated,
                                facts: {
                                  ...j.facts,
                                  date: updated.date,
                                  ...(updated.from !== j.from ||
                                  updated.to !== j.to
                                    ? {
                                        regime: "none" as const,
                                        passengerQualified: null,
                                        singleTicket: null,
                                      }
                                    : {}),
                                },
                              }
                            : j,
                        ),
                      )
                    }
                  />
                </>
              )}
            </section>
          )}
          {page === "Rights calculator" && current && (
            <AssessmentForm
              key={current.id}
              from={current.from}
              to={current.to}
              facts={current.facts}
              save={(facts) =>
                save(
                  items.map((j) =>
                    j.id === current.id ? { ...j, facts, date: facts.date } : j,
                  ),
                )
              }
            />
          )}
          {page === "Regulations" && <Regulations />}
          {page === "API" && (
            <section className="panel">
              <h2>Developer API</h2>
              <ApiHealth />
              <a href={"http://localhost:" + localPorts.api + "/api/v1/health"}>
                Check API health ↗
              </a>
              <p>
                <a
                  href="http://localhost:8787/docs"
                  target="_blank"
                  rel="noreferrer"
                >
                  Interactive API reference ↗
                </a>
              </p>
            </section>
          )}
          {page === "Claims" && current && (
            <ClaimWorkspace key={current.id} journey={current} />
          )}
          {page === "Expenses" && current && (
            <Expenses key={current.id} id={current.id} />
          )}
          {page === "Deadlines" && current && (
            <Deadlines key={current.id} id={current.id} facts={current.facts} />
          )}
          {page === "Demo scenarios" && (
            <Scenarios
              open={(j) => {
                const item = { ...j, id: crypto.randomUUID() };
                save([item, ...items]);
                setSelected(item.id);
                navigate("Rights calculator");
              }}
            />
          )}
          {page === "Airport assistance" && <Assistance />}
          {page === "Decision workbench" && <Decisions />}
          {page === "API" && <ApiKeys />}
          {page === "Settings" && (
            <Account
              journeys={items}
              importJourneys={(list) => {
                const merged = [...items];
                for (const j of list) {
                  const i = merged.findIndex((x) => x.id === j.id);
                  if (i >= 0) merged[i] = j;
                  else merged.push(j);
                }
                save(merged);
              }}
            />
          )}
          {page === "Evidence wallet" && <EvidenceFiles />}
        </motion.div>
      </main>
      {modal && <JourneyDialog close={() => setModal(false)} save={add} />}
    </div>
  );
}
const features = tableFeatures({});
const journeySchema = z.object({
  from: z.string().regex(/^[A-Za-z]{3}$/),
  to: z.string().regex(/^[A-Za-z]{3}$/),
  flight: z.string().min(2),
  date: z.iso.date(),
  distance: z
    .string()
    .regex(/^\d+(\.\d+)?$/)
    .refine((v) => Number(v) > 0),
  delay: z.string().regex(/^\d+$/),
  regime: z.enum(["UK", "EU", "none"]),
});
type JourneyForm = z.infer<typeof journeySchema>;
function JourneyDialog({
  close,
  save,
}: {
  close: () => void;
  save: (d: FormData) => void;
}) {
  const [booking, setBooking] = useState("");
  const [airportData, setAirportData] = useState<
    typeof import("@wallet/flight-data") | null
  >(null);
  const [origin, setOrigin] = useState(""),
    [destination, setDestination] = useState("");
  function loadAirports() {
    if (!airportData) void import("@wallet/flight-data").then(setAirportData);
  }
  function calculate() {
    const a = airportData?.findAirport(origin),
      b = airportData?.findAirport(destination);
    if (a && b) {
      const r = Math.PI / 180;
      const h =
        Math.sin(((b.lat - a.lat) * r) / 2) ** 2 +
        Math.cos(a.lat * r) *
          Math.cos(b.lat * r) *
          Math.sin(((b.lon - a.lon) * r) / 2) ** 2;
      setValue(
        "distance",
        String(Math.round(6371 * 2 * Math.asin(Math.min(1, Math.sqrt(h))))),
      );
      setImportError("Distance calculated from OurAirports coordinates.");
    } else setImportError("Select two known airport codes first.");
  }
  const [importError, setImportError] = useState("");
  const {
    register,
    handleSubmit,
    setError,
    setValue,
    formState: { errors },
  } = useForm<JourneyForm>({ defaultValues: { regime: "none" } });
  const submit = handleSubmit((values) => {
    const parsed = journeySchema.safeParse(values);
    if (!parsed.success) {
      for (const issue of parsed.error.issues)
        setError(issue.path[0] as keyof JourneyForm, {
          message: issue.message,
        });
      return;
    }
    const d = new FormData();
    Object.entries(parsed.data).forEach(([k, v]) => d.set(k, v));
    save(d);
  });
  return (
    <div className="overlay">
      <section
        role="dialog"
        aria-modal="true"
        aria-label="Add journey"
        className="dialog"
      >
        <button className="icon close" onClick={close} aria-label="Close">
          <X />
        </button>
        <h2>Add a journey</h2>
        <p>Enter your booked flight and known disruption details.</p>
        <details>
          <summary>Import booking confirmation</summary>
          <label>
            Read PDF or text file locally
            <input
              type="file"
              accept=".pdf,.txt,application/pdf,text/plain"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                try {
                  const { readBookingFile } = await import("./booking-file");
                  setBooking(await readBookingFile(f));
                  setImportError(
                    "File read locally. Extract and review the fields below.",
                  );
                } catch (err) {
                  setImportError(String(err));
                }
              }}
            />
          </label>
          <label>
            Booking text
            <textarea
              value={booking}
              maxLength={10000}
              onChange={(e) => setBooking(e.target.value)}
            />
          </label>
          <button
            className="outline"
            type="button"
            onClick={() => {
              try {
                const parsed = parseBooking(booking);
                for (const k of ["from", "to", "flight", "date"] as const)
                  if (parsed[k]) setValue(k, parsed[k]);
                setImportError("Review all extracted fields before saving.");
              } catch {
                setImportError("Unable to parse booking text.");
              }
            }}
          >
            Extract fields
          </button>
          <p role="status">{importError}</p>
        </details>
        <InboxPicker
          select={(v) => {
            for (const k of ["from", "to", "flight", "date"] as const)
              if (v[k]) setValue(k, v[k]);
          }}
        />
        <form className="fields" onSubmit={submit}>
          {(
            [
              ["from", "Origin IATA", "LHR"],
              ["to", "Destination IATA", "MAD"],
              ["flight", "Flight number", "BA 464"],
              ["date", "Flight date", ""],
              ["distance", "Distance (km)", ""],
              ["delay", "Arrival delay (minutes)", ""],
            ] as const
          ).map(([name, label, placeholder]) => (
            <label key={name}>
              {label}
              <input
                {...register(name)}
                list={
                  name === "from"
                    ? "origins"
                    : name === "to"
                      ? "destinations"
                      : undefined
                }
                onFocus={
                  name === "from" || name === "to" ? loadAirports : undefined
                }
                onChange={(e) => {
                  register(name).onChange(e);
                  if (name === "from") setOrigin(e.target.value.toUpperCase());
                  if (name === "to")
                    setDestination(e.target.value.toUpperCase());
                }}
                type={
                  name === "date"
                    ? "date"
                    : name === "distance" || name === "delay"
                      ? "number"
                      : "text"
                }
                placeholder={placeholder}
                required
                min={name === "distance" ? 1 : 0}
              />
              {errors[name] && (
                <span role="alert">{errors[name]?.message}</span>
              )}
            </label>
          ))}
          <datalist id="origins">
            {airportData?.searchAirports(origin, 20).map((a) => (
              <option key={a.icao} value={a.iata}>
                {a.city} · {a.name} · {a.icao}
              </option>
            ))}
          </datalist>
          <datalist id="destinations">
            {airportData?.searchAirports(destination, 20).map((a) => (
              <option key={a.icao} value={a.iata}>
                {a.city} · {a.name} · {a.icao}
              </option>
            ))}
          </datalist>
          <button
            type="button"
            className="outline"
            onClick={() => {
              loadAirports();
              calculate();
            }}
          >
            Calculate airport distance
          </button>
          <p role="status">{importError}</p>
          <label>
            Applicable regime
            <select {...register("regime")}>
              <option>UK</option>
              <option>EU</option>
              <option value="none">Unknown</option>
            </select>
          </label>
          <Button>Save journey</Button>
        </form>
      </section>
    </div>
  );
}
function ApiHealth() {
  const health = useQuery({
    queryKey: ["api-health"],
    queryFn: async () => {
      const r = await fetch(
        "http://localhost:" + localPorts.api + "/api/v1/health",
      );
      if (!r.ok) throw new Error("API unavailable");
      return r.json();
    },
    retry: false,
  });
  return (
    <p>
      {health.isPending
        ? "Checking local API…"
        : health.isError
          ? "Local API unavailable. Start the Worker on port 8787."
          : "Local API connected."}
    </p>
  );
}
const journeyColumns = [
  { accessorKey: "flight", header: "Flight" },
  { accessorKey: "date", header: "Date" },
] as const;
function JourneyList({
  items,
  open,
}: {
  items: Journey[];
  open: (j: Journey) => void;
}) {
  const table = useTable({ features, data: items, columns: journeyColumns });
  return (
    <div className="journeys">
      {table.getRowModel().rows.map((row) => {
        const j = row.original;
        return (
          <button className="journey" key={row.id} onClick={() => open(j)}>
            <div className="planeicon">
              <Plane size={19} />
            </div>
            <div className="journeyname">
              <b>
                {j.from} <span>→</span> {j.to}
              </b>
              <small>
                {j.flight} · {j.date}
              </small>
            </div>
            <span className="pill amber">
              <AlertTriangle size={14} /> Disrupted
            </span>
            <ChevronRight size={17} />
          </button>
        );
      })}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={new QueryClient()}>
    <App />
  </QueryClientProvider>,
);
