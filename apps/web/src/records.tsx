import { regulatoryDeadlines, type Facts } from "@wallet/rights-engine";
import { useState } from "react";
import { saveBlob } from "./claim-workspace";
type Expense = {
  id: string;
  category: string;
  amount: number;
  currency: string;
  date: string;
  status: string;
  reason: string;
};
type Deadline = { id: string; title: string; date: string; kind: string };
function useRecords<T>(key: string) {
  const [rows, setRows] = useState<T[]>(() =>
    JSON.parse(localStorage.getItem(key) || "[]"),
  );
  function save(v: T[]) {
    setRows(v);
    localStorage.setItem(key, JSON.stringify(v));
  }
  return [rows, save] as const;
}
export function Expenses({ id }: { id: string }) {
  const [rows, save] = useRecords<Expense>("wallet-expenses-" + id);
  const [message, setMessage] = useState("");
  async function sync(r: Expense) {
    try {
      const session = await (await fetch("/api/auth/get-session")).json(),
        user = session?.user?.id;
      const remote = localStorage.getItem("wallet-remote-" + user + "-" + id);
      if (!remote) throw Error("Save the journey to your account first.");
      const key = "wallet-expense-synced-" + user + "-" + r.id;
      if (localStorage.getItem(key)) {
        setMessage("Expense already saved.");
        return;
      }
      const response = await fetch("/api/v1/journeys/" + remote + "/expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category: r.category,
          amountMinor: r.amount,
          currency: r.currency,
          date: r.date,
          status: r.status,
          reason: r.reason,
        }),
      });
      if (!response.ok) throw Error("Expense could not be saved.");
      localStorage.setItem(key, (await response.json()).id);
      setMessage("Expense saved to account.");
    } catch (e) {
      setMessage(String(e));
    }
  }
  return (
    <section className="panel">
      <h2>Journey expenses</h2>
      <p>Recorded costs require review before reimbursement.</p>
      <form
        className="fields"
        onSubmit={(e) => {
          e.preventDefault();
          const f = e.currentTarget,
            d = new FormData(f);
          save([
            ...rows,
            {
              id: crypto.randomUUID(),
              category: String(d.get("category")),
              amount: Math.round(Number(d.get("amount")) * 100),
              currency: String(d.get("currency")),
              date: String(d.get("date")),
              status: String(d.get("status")),
              reason: String(d.get("reason")),
            },
          ]);
          f.reset();
        }}
      >
        <label>
          Category
          <select name="category">
            {[
              "Meals",
              "Accommodation",
              "Ground transportation",
              "Alternative transport",
              "Other",
            ].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label>
          Amount
          <input name="amount" type="number" min=".01" step=".01" required />
        </label>
        <label>
          Currency
          <select name="currency">
            {["EUR", "GBP", "USD", "CHF", "CAD", "AUD", "INR"].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label>
          Date
          <input name="date" type="date" required />
        </label>
        <label>
          Reimbursement status
          <select name="status">
            <option>Recorded</option>
            <option>Submitted</option>
            <option>Approved</option>
            <option>Paid</option>
            <option>Rejected</option>
          </select>
        </label>
        <label>
          Justification
          <input name="reason" required />
        </label>
        <button className="primary">Record expense</button>
      </form>
      {rows.map((r) => (
        <div className="journey" key={r.id}>
          <div className="journeyname">
            <b>
              {r.category} · {r.currency} {(r.amount / 100).toFixed(2)}
            </b>
            <small>
              {r.date} · {r.status} · {r.reason}
            </small>
          </div>
          <button className="textbtn" onClick={() => void sync(r)}>
            Save to account
          </button>
          <button
            className="textbtn"
            onClick={() => save(rows.filter((x) => x.id !== r.id))}
          >
            Remove
          </button>
        </div>
      ))}
      <p role="status">{message}</p>
    </section>
  );
}
export function Deadlines({ id, facts }: { id: string; facts: Facts }) {
  const [rows, save] = useRecords<Deadline>("wallet-deadlines-" + id);
  const [suggestions, setSuggestions] = useState<ReturnType<
    typeof regulatoryDeadlines
  > | null>(null);
  const [message, setMessage] = useState(""),
    [notifications, setNotifications] = useState<
      { id: string; reminderId: string; read: boolean }[]
    >([]);
  async function schedule(r: Deadline) {
    try {
      const response = await fetch("/api/v1/reminders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: r.title,
          dueAt: Date.parse(r.date + "T00:00:00Z"),
        }),
      });
      if (!response.ok)
        throw Error(
          "Sign in and start the Worker to schedule account reminders.",
        );
      setMessage(
        "Account reminder scheduled for midnight UTC on the selected date.",
      );
    } catch (e) {
      setMessage(String(e));
    }
  }
  async function loadNotifications() {
    try {
      const r = await fetch("/api/v1/notifications");
      if (!r.ok) throw Error("Sign in to view notifications.");
      setNotifications((await r.json()).items);
    } catch (e) {
      setMessage(String(e));
    }
  }

  const esc = (s: string) =>
    s
      .replace(/\\/g, "\\\\")
      .replace(/\n/g, "\\n")
      .replace(/,/g, "\\,")
      .replace(/;/g, "\\;");
  function ics() {
    const now = new Date()
      .toISOString()
      .replace(/[-:]/g, "")
      .replace(/\.\d{3}/, "");
    const body = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Rights Wallet//EN",
      ...rows.flatMap((r) => [
        "BEGIN:VEVENT",
        "UID:" + r.id + "@rights-wallet",
        "DTSTAMP:" + now,
        "DTSTART;VALUE=DATE:" + r.date.replace(/-/g, ""),
        "SUMMARY:" + esc(r.title),
        "DESCRIPTION:" + esc(r.kind),
        "END:VEVENT",
      ]),
      "END:VCALENDAR",
    ].join("\r\n");
    saveBlob("deadlines.ics", new Blob([body], { type: "text/calendar" }));
  }
  return (
    <section className="panel">
      <h2>Deadline calendar</h2>
      <p>
        Enter verified dates. Court limitation periods vary by jurisdiction.
      </p>
      {facts.regime !== "none" && (
        <details>
          <summary>Check regulatory deadlines</summary>
          <form
            className="fields"
            onSubmit={(e) => {
              e.preventDefault();
              const d = new FormData(e.currentTarget);
              setSuggestions(
                regulatoryDeadlines(
                  String(d.get("departure")),
                  facts.regime as "EU" | "UK",
                  String(d.get("request")) || undefined,
                ),
              );
            }}
          >
            <label>
              Actual departure date
              <input type="date" name="departure" required />
            </label>
            <label>
              Claim request date if submitted
              <input type="date" name="request" />
            </label>
            <button className="outline">Check dates</button>
          </form>
          {suggestions && (
            <>
              <p>{suggestions.uncertainty}</p>
              {suggestions.items.map((s) => (
                <p key={s.kind}>
                  {s.kind} · {s.date} · <a href={s.source}>Source ↗</a>
                </p>
              ))}
            </>
          )}
        </details>
      )}
      <form
        className="fields"
        onSubmit={(e) => {
          e.preventDefault();
          const f = e.currentTarget,
            d = new FormData(f);
          save([
            ...rows,
            {
              id: crypto.randomUUID(),
              title: String(d.get("title")),
              date: String(d.get("date")),
              kind: String(d.get("kind")),
            },
          ]);
          f.reset();
        }}
      >
        <label>
          Reminder title
          <input name="title" required />
        </label>
        <label>
          Deadline date
          <input name="date" type="date" required />
        </label>
        <label>
          Deadline type
          <select name="kind">
            {[
              "Airline submission",
              "Response",
              "Reimbursement",
              "Escalation",
              "Court limitation",
              "Other",
            ].map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
        <button className="primary">Add reminder</button>
      </form>
      {rows
        .slice()
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((r) => (
          <div className="journey" key={r.id}>
            <div className="journeyname">
              <b>{r.title}</b>
              <small>
                {r.date} · {r.kind}
              </small>
            </div>
            <button className="textbtn" onClick={() => void schedule(r)}>
              Schedule account reminder
            </button>
            <button
              className="textbtn"
              onClick={() => save(rows.filter((x) => x.id !== r.id))}
            >
              Remove
            </button>
          </div>
        ))}
      <p role="status">{message}</p>
      <button className="outline" onClick={() => void loadNotifications()}>
        Check account notifications
      </button>
      {notifications.map((n) => (
        <div className="journey" key={n.id}>
          <span>
            Reminder due · {n.reminderId.slice(0, 8)} {n.read ? "· Read" : ""}
          </span>
          {!n.read && (
            <button
              className="textbtn"
              onClick={async () => {
                const r = await fetch("/api/v1/notifications/" + n.id, {
                  method: "PATCH",
                });
                if (r.ok) void loadNotifications();
                else setMessage("Unable to mark as read.");
              }}
            >
              Mark read
            </button>
          )}
        </div>
      ))}
      <button className="outline" onClick={ics}>
        Export calendar
      </button>
    </section>
  );
}
