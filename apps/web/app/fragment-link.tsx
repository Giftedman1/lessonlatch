import type { ComponentProps } from "react";

// Use document navigation so the browser supplies native loading feedback.
export function FragmentLink(props: ComponentProps<"a">) {
  return <a {...props} />;
}
