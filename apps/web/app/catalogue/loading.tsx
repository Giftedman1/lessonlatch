export default function Loading() {
  return (
    <div className="stack" role="status">
      <p>Loading courses…</p>
      <div className="skeleton" aria-hidden="true" />
      <div className="skeleton" aria-hidden="true" />
    </div>
  );
}
