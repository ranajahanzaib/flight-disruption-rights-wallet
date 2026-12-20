import { compareEU, evaluate, type Facts } from "@wallet/rights-engine";
import React, { Suspense, lazy, useState } from "react";
import { JurisdictionCheck } from "./jurisdiction-check";
const DistanceChart = lazy(() => import("./distance-chart"));
export function AssessmentForm({
  facts,
  save,
  from,
  to,
}: {
  facts: Facts;
  save: (f: Facts) => void;
  from: string;
  to: string;
}) {
  const [error, setError] = useState("");
  const result = evaluate(facts);
  const optional = (d: FormData, k: string) =>
    String(d.get(k) ?? "").trim() === "" ? null : Number(d.get(k));
  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    const bool = (k: string) =>
      d.get(k) === "yes" ? true : d.get(k) === "no" ? false : null;
    save({
      ...facts,
      date: String(d.get("date")),
      regime: d.get("regime") as Facts["regime"],
      disruption: d.get("disruption") as Facts["disruption"],
      boardingInvoluntary: bool("involuntary"),
      boardingReasonValid: bool("boardingReason"),
      distanceKm: Number(d.get("distance")),
      arrivalDelay: optional(d, "arrival"),
      departureDelay: optional(d, "departure"),
      noticeDays: optional(d, "notice"),
      passengers: Number(d.get("passengers")),
      cause: d.get("cause") as Facts["cause"],
      settled: bool("settled"),
      passengerQualified: bool("qualified"),
      singleTicket: bool("single"),
      intraEU: bool("intra"),
      alternativeOffered: bool("offered"),
      alternativeTaken: bool("taken"),
      alternativeArrivalDelay: optional(d, "altArrival"),
      alternativeDepartureAdvance: optional(d, "altAdvance"),
    });
    setError("Assessment updated.");
  }
  const money = new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: result.currency,
  }).format(result.amountMinor / 100);
  return (
    <section className="panel">
      <h2>Assessment facts</h2>
      <p>
        Enter verified facts. Leave unknown timings blank. Estimates require
        independent review.
      </p>
      <JurisdictionCheck
        from={from}
        to={to}
        apply={(regime, passengerQualified, singleTicket, settled) => {
          save({ ...facts, regime, passengerQualified, singleTicket, settled });
          setError("Screening facts applied.");
        }}
      />
      <form
        className="fields"
        key={facts.date + "-" + facts.distanceKm + "-" + facts.cause}
        onSubmit={submit}
      >
        <label>
          Journey date
          <input type="date" name="date" defaultValue={facts.date} required />
        </label>
        <label>
          Regime
          <select name="regime" defaultValue={facts.regime}>
            <option value="none">Unknown</option>
            <option value="EU">EU261</option>
            <option value="UK">UK261</option>
          </select>
        </label>
        <label>
          Disruption
          <select name="disruption" defaultValue={facts.disruption}>
            <option value="delay">Delay</option>
            <option value="cancellation">Cancellation</option>
            <option value="denied-boarding">Denied boarding</option>
          </select>
        </label>
        {(
          [
            ["arrival", "Arrival delay (minutes)", facts.arrivalDelay],
            ["departure", "Departure delay (minutes)", facts.departureDelay],
            ["distance", "Distance (km)", facts.distanceKm],
            ["notice", "Cancellation notice (days)", facts.noticeDays],
            ["passengers", "Passengers", facts.passengers],
            [
              "altArrival",
              "Alternative arrival delay (minutes)",
              facts.alternativeArrivalDelay,
            ],
            [
              "altAdvance",
              "Alternative early departure (minutes)",
              facts.alternativeDepartureAdvance,
            ],
          ] as const
        ).map(([name, label, value]) => (
          <label key={name}>
            {label}
            <input
              name={name}
              type="number"
              min={
                name === "distance" || name === "passengers"
                  ? 1
                  : name === "altArrival"
                    ? -100000
                    : 0
              }
              max={name === "passengers" ? 100 : undefined}
              defaultValue={value ?? ""}
              required={name === "distance" || name === "passengers"}
            />
          </label>
        ))}
        <label>
          Cause
          <select name="cause" defaultValue={facts.cause}>
            <option value="unknown">Unknown</option>
            <option value="ordinary">Ordinary</option>
            <option value="extraordinary">Extraordinary</option>
          </select>
        </label>
        {(
          [
            ["intra", "Intra-EU flight", facts.intraEU],
            ["offered", "Alternative flight offered", facts.alternativeOffered],
            ["taken", "Alternative flight taken", facts.alternativeTaken],
            [
              "involuntary",
              "Boarding denied involuntarily",
              facts.boardingInvoluntary,
            ],
            [
              "boardingReason",
              "Valid reason for boarding refusal",
              facts.boardingReasonValid,
            ],
            [
              "qualified",
              "Booking and check-in requirements met",
              facts.passengerQualified,
            ],
            ["single", "Single ticket", facts.singleTicket],
            ["settled", "Previously settled", facts.settled],
          ] as const
        ).map(([name, label, value]) => (
          <label key={name}>
            {label}
            <select
              name={name}
              defaultValue={value == null ? "unknown" : value ? "yes" : "no"}
            >
              <option value="unknown">Unknown</option>
              <option value="yes">Yes</option>
              <option value="no">No</option>
            </select>
          </label>
        ))}
        <button className="primary">Recalculate</button>
      </form>
      <p role="status">{error}</p>
      {facts.regime !== "none" && (
        <Suspense fallback={null}>
          <DistanceChart
            distance={facts.distanceKm}
            uk={facts.regime === "UK"}
            intraEU={facts.intraEU}
          />
        </Suspense>
      )}
      <h3>{result.state}</h3>
      <p>
        Estimated compensation {money} · Care {result.care}
      </p>
      {result.trace.map((t) => (
        <p key={t}>{t}</p>
      ))}
      <div className="actions">
        {Object.entries(result.rights).map(([name, r]) => (
          <div className="panel" key={name}>
            <b>{name}</b>
            <p>{r.state}</p>
            <a href={r.source}>Article {r.article} ↗</a>
          </div>
        ))}
      </div>
      <p>Rule version {result.ruleVersion}</p>
      {facts.regime === "EU" && (
        <details>
          <summary>Compare EU rule versions</summary>
          <p>
            Informational simulation for supported facts. Revised rules apply
            from 23 October 2027.
          </p>
          {Object.entries(compareEU(facts))
            .filter(([k]) => k !== "simulation")
            .map(([k, v]) => {
              if (typeof v === "boolean") return null;
              return (
                <p key={k}>
                  {k === "current" ? "Original rules" : "Revised rules"} ·{" "}
                  {v.state} ·{" "}
                  {new Intl.NumberFormat("en-GB", {
                    style: "currency",
                    currency: v.currency,
                  }).format(v.amountMinor / 100)}
                </p>
              );
            })}
        </details>
      )}
      <a href={result.source} target="_blank" rel="noreferrer">
        Official source ↗
      </a>
    </section>
  );
}
