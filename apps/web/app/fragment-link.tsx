import type { ComponentProps } from "react";

// Let the browser load the destination document before scrolling to its fragment.
export function FragmentLink(props: ComponentProps<"a">) {
  return <a {...props} />;
}
