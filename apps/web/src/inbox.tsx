import { useState } from "react";
type Extracted = { from: string; to: string; flight: string; date: string };
export function InboxAddress() {
  const [address, setAddress] = useState(""),
    [message, setMessage] = useState("");
  return (
    <section className="panel">
      <h2>Booking email address</h2>
      <p>
        Requires a configured Cloudflare email routing domain. Rotating the
        address invalidates the previous one.
      </p>
      <button
        className="outline"
        onClick={async () => {
          if (
            !confirm(
              "Create a new address? Any previous address will stop working.",
            )
          )
            return;
          try {
            const r = await fetch("/api/v1/inbox/address", { method: "POST" });
            if (!r.ok)
              throw Error(
                "Email ingestion is unavailable. Check Worker configuration.",
              );
            setAddress((await r.json()).address);
            setMessage("Copy this address and keep it private.");
          } catch (e) {
            setMessage(String(e));
          }
        }}
      >
        Create or rotate address
      </button>
      {address && (
        <label>
          Private address
          <input value={address} readOnly onFocus={(e) => e.target.select()} />
        </label>
      )}
      <p role="status">{message}</p>
    </section>
  );
}
export function InboxPicker({ select }: { select: (v: Extracted) => void }) {
  const [items, setItems] = useState<
      { id: string; extracted: Extracted }[] | null
    >(null),
    [message, setMessage] = useState("");
  async function load() {
    try {
      const r = await fetch("/api/v1/inbox");
      if (!r.ok) throw Error("Sign in to view forwarded bookings.");
      setItems((await r.json()).items);
    } catch (e) {
      setMessage(String(e));
    }
  }
  return (
    <details>
      <summary>Import forwarded email</summary>
      <button type="button" className="outline" onClick={() => void load()}>
        Load inbox
      </button>
      <p role="status">{message}</p>
      {items?.map((i) => (
        <div className="journey" key={i.id}>
          <span>
            {i.extracted.flight || "Unidentified flight"} {i.extracted.from} →{" "}
            {i.extracted.to}
          </span>
          <button
            type="button"
            className="textbtn"
            onClick={() => {
              select(i.extracted);
              setMessage("Review extracted fields before saving.");
            }}
          >
            Use fields
          </button>
        </div>
      ))}
    </details>
  );
}
