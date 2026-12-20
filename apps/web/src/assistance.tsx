import { evaluateVoucher } from "@wallet/rights-engine";
import { useState } from "react";
export function Assistance() {
  const [done, setDone] = useState<string[]>([]);
  const actions = [
    "Ask the operating airline for assistance and written options.",
    "Request appropriate meals and refreshments during the wait.",
    "Ask about accommodation and transport if an overnight stay is necessary.",
    "Request available rerouting options before arranging transport yourself.",
    "Keep messages, screenshots and itemized receipts.",
    "Review refund and voucher terms before accepting.",
  ];
  return (
    <section className="panel">
      <div className="eyebrow">AIRPORT SUPPORT</div>
      <h2>Immediate assistance</h2>
      <p>
        Use this checklist while speaking with the airline. Rights depend on the
        disruption and applicable law.
      </p>
      {actions.map((a) => (
        <label className="journey" key={a}>
          <input
            type="checkbox"
            checked={done.includes(a)}
            onChange={(e) =>
              setDone(
                e.target.checked ? [...done, a] : done.filter((x) => x !== a),
              )
            }
          />
          <span>{a}</span>
        </label>
      ))}
    </section>
  );
}
export function Decisions() {
  const [result, setResult] = useState<ReturnType<
    typeof evaluateVoucher
  > | null>(null);
  return (
    <section className="panel">
      <h2>Compare options</h2>
      {[
        [
          "Cash refund",
          "Returns the unused ticket value when applicable. Statutory compensation is a separate right.",
        ],
        [
          "Airline rerouting",
          "Ask for available routes and written confirmation of arrangements.",
        ],
        [
          "Self-arranged transport",
          "Request airline assistance first. Keep evidence of the options offered and reasonable costs. Reimbursement requires review.",
        ],
        [
          "Voucher",
          "Check value, expiry, restrictions and any settlement language.",
        ],
      ].map(([a, b]) => (
        <div className="journey" key={a}>
          <div>
            <h3>{a}</h3>
            <p>{b}</p>
          </div>
        </div>
      ))}
      <h2>Voucher risk checker</h2>
      <form
        className="fields"
        onSubmit={(e) => {
          e.preventDefault();
          const d = new FormData(e.currentTarget);
          const b = (k: string) =>
            d.get(k) === "yes" ? true : d.get(k) === "no" ? false : null;
          setResult(
            evaluateVoucher({
              valueMinor: Math.round(Number(d.get("value")) * 100),
              cashMinor: d.get("cash")
                ? Math.round(Number(d.get("cash")) * 100)
                : null,
              expires: String(d.get("expires")) || null,
              transferable: b("transfer"),
              refundable: b("refund"),
              restricted: b("restricted") === true,
              waiver: b("waiver") === true,
            }),
          );
        }}
      >
        <label>
          Voucher value
          <input name="value" type="number" min="0" step=".01" required />
        </label>
        <label>
          Cash alternative in same currency
          <input name="cash" type="number" min="0" step=".01" />
        </label>
        <label>
          Expiry
          <input name="expires" type="date" />
        </label>
        {(
          [
            ["transfer", "Transferable"],
            ["refund", "Refundable"],
            ["restricted", "Usage restrictions"],
            ["waiver", "Settlement or waiver language"],
          ] as const
        ).map(([n, l]) => (
          <label key={n}>
            {l}
            <select name={n}>
              <option value="unknown">Unknown</option>
              <option value="yes">Yes</option>
              <option value="no">No</option>
            </select>
          </label>
        ))}
        <button className="primary">Review voucher</button>
      </form>
      {result && (
        <div role="status">
          <h3>Review findings</h3>
          {result.risks.length ? (
            result.risks.map((r) => <p key={r}>{r}</p>)
          ) : (
            <p>
              No specific risks identified from supplied facts. Review the full
              terms.
            </p>
          )}
          <p>
            <a href={result.source}>Legal source ↗</a>
          </p>
        </div>
      )}
    </section>
  );
}
