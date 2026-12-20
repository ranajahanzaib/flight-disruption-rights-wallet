import { provisions } from "@wallet/regulations";
import { useState } from "react";
export function Regulations() {
  const [query, setQuery] = useState(""),
    [jurisdiction, setJurisdiction] = useState("All");
  const filtered = provisions.filter(
    (p) =>
      (jurisdiction === "All" || p.jurisdiction === jurisdiction) &&
      JSON.stringify(p).toLowerCase().includes(query.toLowerCase()),
  );
  return (
    <section className="panel">
      <div className="eyebrow">LEGAL REFERENCE</div>
      <h2>Regulatory explorer</h2>
      <div className="fields">
        <label>
          Search rules
          <input value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <label>
          Jurisdiction
          <select
            value={jurisdiction}
            onChange={(e) => setJurisdiction(e.target.value)}
          >
            {["All", "EU", "UK", "US"].map((j) => (
              <option key={j}>{j}</option>
            ))}
          </select>
        </label>
      </div>
      {filtered.map((p) => (
        <article className="journey" key={p.id}>
          <div>
            <div className="eyebrow">
              {p.jurisdiction} · ARTICLE {p.article}
            </div>
            <h3>{p.citation}</h3>
            <p>{p.conditions}</p>
            <p>Exceptions · {p.exceptions}</p>
            <p>Uncertainty · {p.uncertainty}</p>
            <small>
              Published {p.published ?? "Unverified"} · Effective{" "}
              {p.effective ?? "Unverified"} · Applies{" "}
              {p.applies ?? "Unverified"} · Reviewed {p.verified}
            </small>
            <p>
              <a href={p.url} target="_blank" rel="noreferrer">
                Official source ↗
              </a>
            </p>
          </div>
        </article>
      ))}
      {!filtered.length && <p>No matching provisions.</p>}
      <h3>EU transition</h3>
      <p>
        Current rules apply before 23 October 2027. Revised rules apply from
        that date. Future calculations require specialist review.
      </p>
    </section>
  );
}
