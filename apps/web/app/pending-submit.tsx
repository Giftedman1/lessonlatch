"use client";

import { useFormStatus } from "react-dom";

export function PendingSubmit({
  children,
  busy,
  className = "btn",
}: {
  children: string;
  busy: string;
  className?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      className={className}
      type="submit"
      disabled={pending}
      aria-busy={pending}
    >
      {pending ? busy : children}
    </button>
  );
}
