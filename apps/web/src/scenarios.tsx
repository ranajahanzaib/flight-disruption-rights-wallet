import type { Facts } from "@wallet/rights-engine";
import scenarios from "../../../data/fixtures/scenarios.json";
export function Scenarios({
  open,
}: {
  open: (j: {
    from: string;
    to: string;
    flight: string;
    date: string;
    facts: Facts;
  }) => void;
}) {
  return (
    <section className="panel">
      <div className="eyebrow">SYNTHETIC DATA</div>
      <h2>Demonstration scenarios</h2>
      <p>
        Open a synthetic case to review its facts. These are not live flight
        records.
      </p>
      {scenarios.map((s) => (
        <button
          className="journey"
          key={s.flight}
          onClick={() =>
            open({
              from: s.from_,
              to: s.to,
              flight: s.flight,
              date: s.facts.date,
              facts: s.facts as Facts,
            })
          }
        >
          <div className="journeyname">
            <b>{s.title}</b>
            <small>
              {s.from_} → {s.to} · {s.flight}
            </small>
          </div>
          <span className="textbtn">Open →</span>
        </button>
      ))}
    </section>
  );
}
