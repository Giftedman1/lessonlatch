import type { Metadata } from "next";
import { FragmentLink as Link } from "./fragment-link";
import { FragmentLink } from "./fragment-link";
import Image from "next/image";
import { Fraunces, Inter, IBM_Plex_Mono } from "next/font/google";
import "./globals.css";
import "./discovery.css";
import { publicRegistrationEnabled } from "../lib/public-auth";
import { readDiscovery } from "../lib/discovery";
import { marketClient, marketRole, educatorView } from "../lib/marketplace";
import { serverSupabase } from "../lib/supabase";
import { CourseSearch } from "./course-search";
import { SiteNavigation } from "./site-navigation";

const brand = Fraunces({
  subsets: ["latin"],
  weight: "600",
  variable: "--fraunces",
});
const ui = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--inter",
});
const figures = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: "400",
  variable: "--plex",
});

export const metadata: Metadata = {
  title: { default: "LessonLatch", template: "%s | LessonLatch" },
  description: "Unlock knowledge. Pay as you progress.",
  icons: { icon: "/ledger/logo-favicon.svg" },
};

export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [{ courses, source }, supabase] = await Promise.all([
    readDiscovery(),
    serverSupabase(),
  ]);
  const user = supabase ? (await supabase.auth.getUser()).data.user : null;
  const market = user ? await marketClient() : null;
  const role = marketRole.safeParse(
    (await market?.rpc("market_workspace", { kind: "role" }))?.data,
  ).data;
  const educator = Boolean(role?.educator && !role.admin);
  const profile = educator
    ? educatorView.safeParse(
        (await market?.rpc("market_workspace", { kind: "educator" }))?.data,
      ).data?.profile
    : undefined;
  return (
    <html
      lang="en"
      className={[brand.variable, ui.variable, figures.variable].join(" ")}
    >
      <body>
        <a href="#content" className="skip">
          Skip to content
        </a>
        <header className="topbar discovery-topbar">
          <div className="shell topbar-inner">
            <Link className="logo" href="/" aria-label="LessonLatch home">
              <Image
                src="/ledger/logo-horizontal.svg"
                width={182}
                height={40}
                alt="LessonLatch"
                priority
              />
            </Link>
            <CourseSearch
              available={source === "database"}
              courses={courses.map(
                ({ slug, displayTitle, educator, keywords }) => ({
                  slug,
                  displayTitle,
                  educator,
                  keywords,
                }),
              )}
            />
            <SiteNavigation
              signedIn={Boolean(user)}
              educator={educator}
              displayName={profile?.name}
              registrationOpen={publicRegistrationEnabled()}
            />
          </div>
        </header>
        <main className="shell page" id="content" tabIndex={-1}>
          {children}
        </main>
        <footer className="footer discovery-footer">
          <div className="shell">
            <Link href="/" className="logo" aria-label="LessonLatch home">
              <Image
                src="/ledger/logo-horizontal.svg"
                width={151}
                height={33}
                alt="LessonLatch"
              />
            </Link>
            <nav aria-label="Footer navigation">
              <Link href="/catalogue">Explore courses</Link>
              <Link href="/how-it-works">How it works</Link>
              {!user && (
                <FragmentLink href="/#educators">For educators</FragmentLink>
              )}
              <FragmentLink href="/#faq">FAQ</FragmentLink>
              <Link href="/support">Support</Link>
              <Link href="/support#terms">Terms</Link>
              <Link href="/support#privacy">Privacy</Link>
            </nav>
            <span className="muted micro">
              Reference USD prices · CKB Testnet
            </span>
          </div>
        </footer>
      </body>
    </html>
  );
}
