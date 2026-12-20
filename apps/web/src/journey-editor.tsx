import {
  journeyDetailsSchema,
  type JourneyDetails,
  type Segment,
} from "@wallet/contracts";
import React, { useState } from "react";
export function JourneyEditor({
  journey,
  save,
}: {
  journey: JourneyDetails;
  save: (j: JourneyDetails) => void;
}) {
  const [segments, setSegments] = useState<Segment[]>(() =>
    journey.segments?.length
      ? journey.segments
      : [
          {
            from: journey.from,
            to: journey.to,
            flight: journey.flight,
            carrier: "",
            scheduledDeparture: null,
            scheduledArrival: null,
            actualDeparture: null,
            actualArrival: null,
          },
        ],
  );
  const [names, setNames] = useState(journey.passengers?.join("\n") || ""),
    [reference, setReference] = useState(journey.bookingReference || ""),
    [message, setMessage] = useState("");
  function change(i: number, key: keyof Segment, value: string) {
    setSegments((s) =>
      s.map((v, n) => (n === i ? { ...v, [key]: value || null } : v)),
    );
  }
  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    const candidate = {
      from: segments[0].from,
      to: segments[segments.length - 1].to,
      flight: segments[0].flight,
      date: String(d.get("date")),
      segments,
      passengers: names
        .split("\n")
        .map((n) => n.trim())
        .filter(Boolean),
      bookingReference: reference,
    };
    const parsed = journeyDetailsSchema.safeParse(candidate);
    if (!parsed.success) {
      setMessage(
        "Check airport codes and use ISO times with offsets, such as 2026-12-19T10:30:00+00:00.",
      );
      return;
    }
    for (const s of segments)
      if (
        s.scheduledDeparture &&
        s.scheduledArrival &&
        Date.parse(s.scheduledArrival) < Date.parse(s.scheduledDeparture)
      ) {
        setMessage("Scheduled arrival must follow departure.");
        return;
      }
    save(parsed.data);
    setMessage("Journey details saved.");
  }
  return (
    <details>
      <summary>Edit itinerary and passengers</summary>
      <p>
        Private details are stored locally until you explicitly sync them to
        your account.
      </p>
      <form className="fields" onSubmit={submit}>
        <label>
          Journey date
          <input name="date" type="date" defaultValue={journey.date} required />
        </label>
        {segments.map((s, i) => (
          <fieldset key={i} className="panel fields">
            <legend>Segment {i + 1}</legend>
            {(
              [
                ["from", "Origin IATA"],
                ["to", "Destination IATA"],
                ["flight", "Flight number"],
                ["carrier", "Operating carrier"],
                ["scheduledDeparture", "Scheduled departure with offset"],
                ["scheduledArrival", "Scheduled arrival with offset"],
                ["actualDeparture", "Actual departure with offset"],
                ["actualArrival", "Actual arrival with offset"],
              ] as const
            ).map(([k, label]) => (
              <label key={k}>
                {label}
                <input
                  value={s[k] || ""}
                  required={k === "from" || k === "to" || k === "flight"}
                  placeholder={
                    k.includes("Departure") || k.includes("Arrival")
                      ? "2026-12-19T10:30:00+00:00"
                      : ""
                  }
                  onChange={(e) =>
                    change(
                      i,
                      k,
                      k === "from" || k === "to"
                        ? e.target.value.toUpperCase()
                        : e.target.value,
                    )
                  }
                />
              </label>
            ))}
            {segments.length > 1 && (
              <button
                type="button"
                className="textbtn"
                onClick={() => setSegments(segments.filter((_, n) => n !== i))}
              >
                Remove segment
              </button>
            )}
          </fieldset>
        ))}
        <button
          type="button"
          className="outline"
          disabled={segments.length >= 12}
          onClick={() =>
            setSegments([
              ...segments,
              {
                from: segments[segments.length - 1].to,
                to: "",
                carrier: "",
                flight: "",
                scheduledDeparture: null,
                scheduledArrival: null,
                actualDeparture: null,
                actualArrival: null,
              },
            ])
          }
        >
          Add connection
        </button>
        <label>
          Passenger names, one per line
          <textarea
            value={names}
            onChange={(e) => setNames(e.target.value)}
            rows={3}
          />
        </label>
        <label>
          Booking reference
          <input
            value={reference}
            maxLength={30}
            onChange={(e) => setReference(e.target.value)}
          />
        </label>
        <button className="primary">Save itinerary</button>
      </form>
      <p role="status">{message}</p>
    </details>
  );
}
