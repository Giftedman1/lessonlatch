import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const root = resolve(".");
const fixture = resolve(".env.phase5e-fixture.local");
await mkdir(resolve(fixture, "app"), { recursive: true });
await writeFile(
  resolve(fixture, "next.config.mjs"),
  "import {fileURLToPath} from 'node:url'; export default {turbopack:{root:fileURLToPath(new URL('../',import.meta.url))},devIndicators:false};\n",
);
await writeFile(
  resolve(fixture, "app/layout.tsx"),
  `
import { Fraunces, Inter, IBM_Plex_Mono } from "next/font/google";
import "../../apps/web/app/globals.css";
import "../../apps/web/app/discovery.css";
const brand=Fraunces({subsets:["latin"],weight:"600",variable:"--fraunces"});
const ui=Inter({subsets:["latin"],weight:["400","500","600","700"],variable:"--inter"});
const figures=IBM_Plex_Mono({subsets:["latin"],weight:"400",variable:"--plex"});
export default function Layout({children}:{children:React.ReactNode}){
  return <html lang="en" className={[brand.variable,ui.variable,figures.variable].join(" ")}><body><main className="shell page stack"><p className="eyebrow">Isolated educator presentation fixture</p>{children}</main></body></html>;
}
`,
);
await writeFile(
  resolve(fixture, "app/page.tsx"),
  `
import { EducatorDashboard } from "../../apps/web/app/educator/dashboard";
import type { EducatorEarnings } from "../../apps/web/lib/educator";
const empty: EducatorEarnings = { settlements:0,uniqueLearners:0,checkpointPurchases:0,fullCoursePurchases:0,upgrades:0,courses:[],grossCents:"0",grossShannons:"0",illustrativeCommissionCents:"0",illustrativeCommissionShannons:"0",hypotheticalNetCents:"0",hypotheticalNetShannons:"0" };
export default async function Page({searchParams}:{searchParams:Promise<{fixture?:string}>}) {
  const {fixture}=await searchParams;
  return <EducatorDashboard email="review-educator@example.invalid" catalogue={[]}
    modes={[
      {kind:"testnet",totals:fixture==="unavailable" || fixture==="partial" ? undefined : empty},
      {kind:"simulated",totals:fixture==="unavailable"?undefined:empty},
    ]}
  />;
}
`,
);
const env = Object.fromEntries(
  Object.entries(process.env).filter(
    ([key]) => !/SUPABASE|LESSONLATCH/i.test(key),
  ),
);
const child = spawn(
  process.execPath,
  [
    resolve("node_modules/next/dist/bin/next"),
    "dev",
    fixture,
    "--hostname",
    "127.0.0.1",
    "--port",
    "3238",
  ],
  { cwd: root, windowsHide: true, stdio: "inherit", env },
);
child.on("exit", (code) => {
  process.exitCode = code ?? 1;
});
