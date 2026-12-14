import { spawn } from "node:child_process";
import { cp, mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const root = resolve(".");
const fixture = resolve(".env.phase5b-fixture.local");
await mkdir(resolve(fixture, "app"), { recursive: true });
await cp("apps/web/public/ledger", resolve(fixture, "public/ledger"), {
  recursive: true,
});
await cp("apps/web/postcss.config.mjs", resolve(fixture, "postcss.config.mjs"));
await writeFile(
  resolve(fixture, "next.config.mjs"),
  "import {fileURLToPath} from 'node:url'; export default {turbopack:{root:fileURLToPath(new URL('../',import.meta.url))},devIndicators:false};\n",
);
await writeFile(
  resolve(fixture, "app/layout.tsx"),
  [
    'import { Fraunces, Inter, IBM_Plex_Mono } from "next/font/google";',
    'import "../../apps/web/app/globals.css"; import "../../apps/web/app/discovery.css"; import "../../apps/web/app/course-discovery.css";',
    'const brand=Fraunces({subsets:["latin"],weight:"600",variable:"--fraunces"});',
    'const ui=Inter({subsets:["latin"],weight:["400","500","600","700"],variable:"--inter"});',
    'const figures=IBM_Plex_Mono({subsets:["latin"],weight:"400",variable:"--plex"});',
    'export default function Layout({children}:{children:React.ReactNode}){return <html lang="en" className={[brand.variable,ui.variable,figures.variable].join(" ")}><body><main className="shell page" id="content"><p className="eyebrow">Isolated presentation fixture</p>{children}</main></body></html>;}',
  ].join("\n"),
);
await writeFile(
  resolve(fixture, "app/page.tsx"),
  [
    'import { CourseDetails } from "../../apps/web/app/courses/course-details";',
    'import { CatalogueView } from "../../apps/web/app/catalogue/catalogue-view";',
    'import type { CourseRelease } from "../../apps/web/lib/course-release";',
    'import manifest from "../../content/customer-churn/v1.0.0/manifest.json";',
    'import catalog from "../../content/customer-churn/demo-catalog.json";',
    "export default async function Fixture({searchParams}:{searchParams:Promise<{fixture?:string}>}){",
    ' const {fixture}=await searchParams; if(fixture==="empty") return <CatalogueView courses={[]} source="database" query={{}} />;',
    " const course=catalog[0], paid=course.checkpoints.filter(cp=>!cp.preview);",
    ' const selected=paid.slice(0,fixture==="multiple"?2:1);',
    ' const sum=(field:"cents"|"shannons")=>selected.reduce((amount,cp)=>amount+BigInt(cp[field]),0n).toString();',
    ' const account={userId:"isolated-fixture",checkoutMode:"simulation" as const, available:"0",budget:undefined,progress:[],activity:fixture==="pending"?[{purchaseId:"10000000-0000-4000-8000-000000000001",courseId:course.id,status:"pending" as const,pendingReason:"queued",feeState:"not_yet_known" as const,feeShannons:null,receiptId:null,createdAt:"2026-01-01T00:00:00Z",principalShannons:"4000000",referencePriceCents:"400",mode:"simulation" as const,title:course.title,slug:course.slug,item:"Exploratory data analysis",checkpointId:null}]:[],earnings:undefined,pudgeEarnings:undefined,library:[{courseId:course.id, title:course.title,catalogVersionId:"fixture",fullCents:course.fullCents,fullShannons:course.fullShannons,referenceCreditCents:sum("cents"),settlementCreditShannons:sum("shannons"),fullCoverage:false,checkpoints:selected.map(cp=>({id:cp.id,title:cp.title,assetIds:[]})),receipts:[]}]};',
    ' return <CourseDetails course={course} account={account} release={manifest as CourseRelease} checkout={"paused"} published={false}/>;',
    "}",
  ].join("\n"),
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
    "3232",
  ],
  {
    cwd: root,
    stdio: "inherit",
    windowsHide: true,
    env: {
      ...process.env,
      LESSONLATCH_PUDGE_ADMISSION: "0",
      LESSONLATCH_PUDGE_EXECUTE: "0",
      LESSONLATCH_SIMULATION_ENABLED: "0",
    },
  },
);
child.on("exit", (code) => {
  process.exitCode = code ?? 1;
});
