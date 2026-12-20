import { useQuery, useQueryClient } from "@tanstack/react-query";
import React, { useState } from "react";
export function ApiKeys() {
  const client = useQueryClient();
  const [secret, setSecret] = useState(""),
    [message, setMessage] = useState("");
  const keys = useQuery<{ items: { id: string; label: string }[] }>({
    queryKey: ["keys"],
    queryFn: async () => {
      const r = await fetch("/api/v1/keys");
      if (!r.ok) throw Error("Sign in required");
      return r.json();
    },
    retry: false,
  });
  async function create(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget,
      label = new FormData(form).get("label");
    const r = await fetch("/api/v1/keys", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ label }),
    });
    if (!r.ok) {
      setMessage("Unable to create key.");
      return;
    }
    setSecret((await r.json()).key);
    form.reset();
    setMessage("Copy this key now. It will not be shown again.");
    await client.invalidateQueries({ queryKey: ["keys"] });
  }
  return (
    <section className="panel">
      <h2>Integration keys</h2>
      {keys.isError ? (
        <p>Sign in through Settings to manage API keys.</p>
      ) : (
        <>
          <form className="fields" onSubmit={create}>
            <label>
              Key label
              <input name="label" required maxLength={80} />
            </label>
            <button className="primary">Create key</button>
          </form>
          {secret && (
            <label>
              New key
              <input
                value={secret}
                readOnly
                onFocus={(e) => e.target.select()}
              />
            </label>
          )}
          {keys.data?.items.map((k) => (
            <div className="journey" key={k.id}>
              <span>{k.label}</span>
              <button
                className="textbtn"
                onClick={async () => {
                  if (!confirm("Revoke this API key?")) return;
                  const r = await fetch("/api/v1/keys/" + k.id, {
                    method: "DELETE",
                  });
                  if (r.ok) {
                    setSecret("");
                    await client.invalidateQueries({ queryKey: ["keys"] });
                  } else setMessage("Revocation failed.");
                }}
              >
                Revoke
              </button>
            </div>
          ))}
        </>
      )}
      <p role="status">{message}</p>
    </section>
  );
}
