"use client";

import Link from "next/link";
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
  email,
  signedIn,
  registrationOpen,
}: {
  email?: string;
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
        {links.map(([href, label]) =>
          href.includes("#") ? (
            <FragmentLink
              key={href}
              href={href}
              className="nav-link"
              onClick={close}
            >
              {label}
            </FragmentLink>
          ) : (
            <Link
              key={href}
              href={href}
              className="nav-link"
              aria-current={pathname === href ? "page" : undefined}
              onClick={close}
            >
              {label}
            </Link>
          ),
        )}
        {signedIn ? (
          <>
            <Link
              href="/account"
              className="nav-link member-link"
              onClick={close}
            >
              My learning
              {email && <span title={email}>{email}</span>}
            </Link>
            <form action={signOut}>
              <button className="nav-link" type="submit">
                Sign out
              </button>
            </form>
          </>
        ) : (
          <>
            <Link href="/sign-in" className="nav-link" onClick={close}>
              Sign in
            </Link>
            {registrationOpen && (
              <Link href="/register" className="btn" onClick={close}>
                Get started
              </Link>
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
