import type { JourneyDetails } from "@wallet/contracts";
import { useState } from "react";
export function FlightMonitor({
  journey,
}: {
  journey: JourneyDetails & { id: string };
}) {
  const [status, setStatus] = useState(""),
    [observation, setObservation] = useState<{
      status: string;
      source: string;
      observedAt: string;
      arrivalDelay: number | null;
    } | null>(null);
  async function refresh() {
    try {
      const session = await (await fetch("/api/auth/get-session")).json();
      const remote = localStorage.getItem(
        "wallet-remote-" + session?.user?.id + "-" + journey.id,
      );
      if (!remote)
        throw Error("Save this journey to your account in Settings first.");
      const r = await fetch("/api/v1/journeys/" + remote + "/refresh", {
        method: "POST",
      });
      if (!r.ok) throw Error("Refresh failed.");
      const d = await r.json();
      setObservation(d.observation);
      setStatus(
        d.observation
          ? "Synthetic provider observation loaded."
          : "No provider observation available. Enter actual times manually.",
      );
    } catch (e) {
      setStatus(String(e));
    }
  }
  return (
    <section>
      <h3>Segment timeline</h3>
      {journey.segments?.length ? (
        journey.segments.map((s, i) => (
          <div className="journey" key={i}>
            <div>
              <b>
                {s.from} → {s.to} · {s.flight}
              </b>
              <p>
                Scheduled {s.scheduledDeparture || "Unknown"} →{" "}
                {s.scheduledArrival || "Unknown"}
              </p>
              <p>
                Actual {s.actualDeparture || "Unknown"} →{" "}
                {s.actualArrival || "Unknown"}
              </p>
            </div>
          </div>
        ))
      ) : (
        <p>Add scheduled and actual times in the itinerary editor.</p>
      )}
      <button className="outline" onClick={() => void refresh()}>
        Refresh provider observation
      </button>
      {observation && (
        <p>
          {observation.status} · {observation.source} · {observation.observedAt}{" "}
          · Arrival delay {observation.arrivalDelay ?? "unknown"} minutes
        </p>
      )}
      <p role="status">{status}</p>
    </section>
  );
}
