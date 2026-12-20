import { draftLetter } from "@wallet/claim-generator";
import type { Facts } from "@wallet/rights-engine";
import { evaluate } from "@wallet/rights-engine";
import { useState } from "react";
type Journey = {
  id: string;
  from: string;
  to: string;
  flight: string;
  date: string;
  facts: Facts;
};
const statuses = [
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
];
type Claim = {
  status: string;
  letter: string;
  submitted: string;
  claimed: string;
  accepted: string;
  history: { date: string; note: string }[];
};
export function saveBlob(name: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function ClaimWorkspace({ journey }: { journey: Journey }) {
  const key = "wallet-claim-" + journey.id;
  const [claim, setClaim] = useState<Claim>(
    () =>
      JSON.parse(localStorage.getItem(key) || "null") || {
        status: "Draft",
        letter: draftLetter(journey, evaluate(journey.facts)),
        submitted: "",
        claimed: "",
        accepted: "",
        history: [],
      },
  );
  const [message, setMessage] = useState(""),
    [files, setFiles] = useState<{ id: string; contentType: string }[]>([]),
    [chosen, setChosen] = useState<string[]>([]);
  function update(c: Claim) {
    setClaim(c);
    localStorage.setItem(key, JSON.stringify(c));
  }
  async function loadFiles() {
    try {
      const r = await fetch("/api/v1/evidence");
      if (!r.ok) throw Error("Sign in to load private evidence.");
      setFiles((await r.json()).items);
    } catch (e) {
      setMessage(String(e));
    }
  }
  async function exportFile(format: "txt" | "json" | "html" | "pdf" | "zip") {
    try {
      const { exportClaim } = await import("@wallet/claim-generator");
      const attachments: { name: string; bytes: Uint8Array }[] = [];
      if (format === "zip")
        for (const id of chosen) {
          const r = await fetch("/api/v1/evidence/" + id);
          if (!r.ok) throw Error("Unable to read selected evidence.");
          attachments.push({
            name:
              id +
              "." +
              (r.headers.get("content-type") === "application/pdf"
                ? "pdf"
                : "img"),
            bytes: new Uint8Array(await r.arrayBuffer()),
          });
        }
      const expenses = JSON.parse(
        localStorage.getItem("wallet-expenses-" + journey.id) || "[]",
      );
      const deadlines = JSON.parse(
        localStorage.getItem("wallet-deadlines-" + journey.id) || "[]",
      );
      saveBlob(
        "claim-pack." + format,
        await exportClaim(
          {
            journey,
            assessment: evaluate(journey.facts),
            letter: claim.letter,
            expenses,
            deadlines,
            claim: {
              status: claim.status,
              submitted: claim.submitted,
              claimed: claim.claimed,
              accepted: claim.accepted,
              history: claim.history,
            },
          },
          format,
          attachments,
        ),
      );
      setMessage("Claim pack exported.");
    } catch (e) {
      setMessage(String(e));
    }
  }
  return (
    <section className="panel">
      <div className="eyebrow">CLAIM WORKSPACE</div>
      <h2>{journey.flight} claim</h2>
      <form
        className="fields"
        onSubmit={(e) => {
          e.preventDefault();
          setMessage("Claim saved.");
        }}
      >
        <label>
          Status
          <select
            value={claim.status}
            onChange={(e) =>
              update({
                ...claim,
                status: e.target.value,
                history: [
                  ...claim.history,
                  {
                    date: new Date().toISOString(),
                    note: "Status: " + e.target.value,
                  },
                ],
              })
            }
          >
            {statuses.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label>
          Submission date
          <input
            type="date"
            value={claim.submitted}
            onChange={(e) => update({ ...claim, submitted: e.target.value })}
          />
        </label>
        <label>
          Claimed amount and currency
          <input
            value={claim.claimed}
            onChange={(e) => update({ ...claim, claimed: e.target.value })}
          />
        </label>
        <label>
          Accepted amount and currency
          <input
            value={claim.accepted}
            onChange={(e) => update({ ...claim, accepted: e.target.value })}
          />
        </label>
        <label>
          Editable letter
          <textarea
            rows={8}
            value={claim.letter}
            onChange={(e) => update({ ...claim, letter: e.target.value })}
          />
        </label>
        <button className="primary">Save claim</button>
      </form>
      {claim.history.map((h, i) => (
        <p key={i}>
          {h.date.slice(0, 10)} · {h.note}
        </p>
      ))}
      <button
        className="outline"
        onClick={async () => {
          try {
            const remote = localStorage.getItem(
              "wallet-remote-" +
                (await (await fetch("/api/auth/get-session")).json())?.user
                  ?.id +
                "-" +
                journey.id,
            );
            if (!remote)
              throw Error(
                "Save this journey to your account in Settings first.",
              );
            const headers = { "Content-Type": "application/json" };
            let r = await fetch("/api/v1/claims", {
              method: "POST",
              headers,
              body: JSON.stringify({ journeyId: remote }),
            });
            if (!r.ok) throw Error("Unable to create claim.");
            const c = await r.json();
            r = await fetch("/api/v1/claims/" + c.id, {
              method: "PATCH",
              headers,
              body: JSON.stringify({
                status: claim.status,
                letter: claim.letter,
                submittedAt: claim.submitted || null,
              }),
            });
            if (!r.ok) throw Error("Unable to save claim.");
            r = await fetch("/api/v1/claims/" + c.id + "/generate", {
              method: "POST",
            });
            if (!r.ok) throw Error("Unable to generate snapshot.");
            setMessage("Claim and assessment snapshot saved to account.");
          } catch (e) {
            setMessage(String(e));
          }
        }}
      >
        Save claim to account
      </button>
      <button className="outline" onClick={() => void loadFiles()}>
        Select private evidence for ZIP
      </button>
      {files.map((f) => (
        <label className="journey" key={f.id}>
          <input
            type="checkbox"
            checked={chosen.includes(f.id)}
            onChange={(e) =>
              setChosen(
                e.target.checked
                  ? [...chosen, f.id]
                  : chosen.filter((x) => x !== f.id),
              )
            }
          />
          {f.contentType} · {f.id.slice(0, 8)}
        </label>
      ))}
      <div className="actions">
        {(["txt", "json", "html", "pdf", "zip"] as const).map((f) => (
          <button
            className="outline"
            key={f}
            onClick={() => void exportFile(f)}
          >
            Export {f.toUpperCase()}
          </button>
        ))}
      </div>
      <p role="status">{message}</p>
      <p>
        PDF uses Noto Sans. Use HTML or text if your letter contains unsupported
        characters.
      </p>
      <p>
        <a href="https://www.caa.co.uk/air-passengers/travel-problems-and-rights/travel-complaints/">
          UK complaint guidance ↗
        </a>
      </p>
    </section>
  );
}
