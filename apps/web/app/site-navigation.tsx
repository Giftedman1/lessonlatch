"use client";

import { FragmentLink } from "./fragment-link";
import { usePathname } from "next/navigation";
import { useRef } from "react";
import { signOut } from "./account/actions";

const links = [
  ["/catalogue", "Explore courses"],
  ["/how-it-works", "How it works"],
  ["/#educators", "For educators"],
] as const;

export function SiteNavigation({
  educator,
  displayName,
  signedIn,
  registrationOpen,
}: {
  educator: boolean;
  displayName?: string;
  signedIn: boolean;
  registrationOpen: boolean;
}) {
  const menu = useRef<HTMLDetailsElement>(null);
  const pathname = usePathname();
  const close = () => {
    if (menu.current) menu.current.open = false;
  };

  function entries() {
    return (
      <>
        {(educator
          ? [
              [
                "/educator",
                displayName
                  ? "Educator dashboard · " + displayName
                  : "Educator dashboard",
              ],
              ["/educator/courses", "My courses"],
              ["/educator#revenue", "Sales and earnings"],
              ["/educator/courses?view=profile", "My profile"],
              ["/account/security", "Account settings"],
            ]
          : signedIn
            ? [
                ...links.filter(([href]) => href !== "/#educators"),
                ["/account", "My learning"],
                ["/account#history", "Purchase history"],
                ["/account/security", "Account settings"],
              ]
            : links
        ).map(([href, label]) => (
          <FragmentLink
            key={href}
            href={href}
            className="nav-link"
            aria-current={pathname === href ? "page" : undefined}
            onClick={close}
          >
            {label}
          </FragmentLink>
        ))}
        {signedIn ? (
          <>
            <form action={signOut}>
              <button className="nav-link" type="submit">
                Sign out
              </button>
            </form>
          </>
        ) : (
          <>
            <FragmentLink href="/sign-in" className="nav-link" onClick={close}>
              Sign in
            </FragmentLink>
            {registrationOpen && (
              <FragmentLink href="/register" className="btn" onClick={close}>
                Get started
              </FragmentLink>
            )}
          </>
        )}
      </>
    );
  }

  return (
    <>
      <nav className="desktop-nav discovery-nav" aria-label="Main navigation">
        {entries()}
      </nav>
      <details
        className="mobile-nav"
        ref={menu}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            close();
            menu.current?.querySelector("summary")?.focus();
          }
        }}
      >
        <summary className="btn alt">Menu</summary>
        <nav aria-label="Mobile navigation">{entries()}</nav>
      </details>
    </>
  );
}
