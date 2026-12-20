import { resolveJurisdiction, type CarrierRegion } from "@wallet/rights-engine";
import React, { useState } from "react";
export function JurisdictionCheck({
  from,
  to,
  apply,
}: {
  from: string;
  to: string;
  apply: (
    r: "EU" | "UK",
    qualified: boolean | null,
    single: boolean | null,
    benefits: boolean | null,
  ) => void;
}) {
  const [result, setResult] = useState<ReturnType<
      typeof resolveJurisdiction
    > | null>(null),
    [message, setMessage] = useState("");
  async function check(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = new FormData(e.currentTarget),
      air = await import("@wallet/flight-data");
    const a = air.findAirport(from),
      b = air.findAirport(to);
    if (!a || !b) {
      setMessage("Airport coordinates or country data unavailable.");
      setResult(null);
      return;
    }
    const tri = (k: string) =>
      d.get(k) === "yes" ? true : d.get(k) === "no" ? false : null;
    const f = {
      originCountry: a.country,
      destinationCountry: b.country,
      operatingCarrierRegion: d.get("carrier") as CarrierRegion,
      singleTicket: tri("single"),
      passengerQualified: tri("qualified"),
      benefitsReceived: tri("benefits"),
    };
    setResult(resolveJurisdiction(f));
    setMessage(
      "Country screening only. Confirm territorial and itinerary exceptions.",
    );
    setFacts(f);
  }
  const [facts, setFacts] = useState<{
    singleTicket: boolean | null;
    passengerQualified: boolean | null;
    benefitsReceived: boolean | null;
  } | null>(null);
  return (
    <details>
      <summary>Check jurisdiction</summary>
      <p>
        {from} → {to} · Operating carrier jurisdiction is based on its licence.
      </p>
      <form className="fields" onSubmit={check}>
        <label>
          Operating carrier jurisdiction
          <select name="carrier">
            <option value="unknown">Unknown</option>
            <option value="EU">EU licensed</option>
            <option value="UK">UK licensed</option>
            <option value="other">Other</option>
          </select>
        </label>
        {(
          [
            ["single", "Single ticket"],
            ["qualified", "Booking and check-in requirements met"],
            ["benefits", "Benefits already received"],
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
        <button className="outline">Screen jurisdiction</button>
      </form>
      <p role="status">{message}</p>
      {result && (
        <>
          <p>
            Possible regimes · {result.regimes.join(", ") || "None established"}
          </p>
          {result.notes.map((n) => (
            <p key={n}>{n}</p>
          ))}
          {result.missing.length > 0 && (
            <p>Missing · {result.missing.join(", ")}</p>
          )}
          {facts &&
            result.regimes.map((r) => (
              <button
                className="outline"
                key={r}
                onClick={() =>
                  apply(
                    r,
                    facts.passengerQualified,
                    facts.singleTicket,
                    facts.benefitsReceived,
                  )
                }
              >
                Use {r} screening facts
              </button>
            ))}
        </>
      )}
    </details>
  );
}
