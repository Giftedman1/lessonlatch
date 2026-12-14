"use client";
import { useState } from "react";
export function ReplayAsset({ assetId }: { assetId: string }) {
  const [url, setUrl] = useState("");
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  async function authorize() {
    setPending(true);
    setUrl("");
    setMessage("");
    try {
      const response = await fetch("/api/v1/content/" + assetId + "/access", {
        method: "POST",
      });
      const result = await response.json();
      if (!response.ok || typeof result.url !== "string")
        throw new Error("Unavailable");
      setUrl(result.url);
    } catch {
      setMessage("We couldn’t get the sample link. Try again.");
    } finally {
      setPending(false);
    }
  }
  return (
    <div className="stack">
      <div className="row">
        <button
          className="btn alt"
          type="button"
          onClick={authorize}
          aria-busy={pending}
          disabled={pending}
        >
          {pending ? "Getting sample link…" : "Get sample link"}
        </button>
        {url && (
          <a
            className="inline-link"
            href={url}
            target="_blank"
            rel="noreferrer"
          >
            Open sample CSV (opens in a new tab)
          </a>
        )}
      </div>
      {url && (
        <p className="micro muted" role="status">
          Sample link ready. It expires after 60 seconds.
        </p>
      )}
      {message && (
        <p className="notice error" role="alert">
          {message}
        </p>
      )}
    </div>
  );
}
