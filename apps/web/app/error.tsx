"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <section className="panel stack">
      <h1>Page unavailable</h1>
      <p role="alert" className="notice error">
        We couldn’t load this page. Try again or browse the catalogue.
      </p>
      <div>
        <button className="btn" onClick={reset}>
          Try again
        </button>{" "}
        <a className="inline-link" href="/catalogue">
          Browse catalogue
        </a>
      </div>
    </section>
  );
}
