import { spawn } from "node:child_process";
import { cp, mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const root = resolve(".");
const fixture = resolve(".env.phase5c-fixture.local");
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
  `
import { Fraunces, Inter, IBM_Plex_Mono } from "next/font/google";
import "../../apps/web/app/globals.css";
import "../../apps/web/app/discovery.css";
const brand = Fraunces({subsets:["latin"],weight:"600",variable:"--fraunces"});
const ui = Inter({subsets:["latin"],weight:["400","500","600","700"],variable:"--inter"});
const figures = IBM_Plex_Mono({subsets:["latin"],weight:"400",variable:"--plex"});
export default function Layout({children}:{children:React.ReactNode}) {
  return <html lang="en" className={[brand.variable,ui.variable,figures.variable].join(" ")}><body>
    <main className="shell page stack" id="content">
      <p className="eyebrow">Isolated presentation fixture</p>
      {children}
    </main>
  </body></html>;
}
`,
);
await writeFile(
  resolve(fixture, "app/page.tsx"),
  `
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { LearningLibrary } from "../../apps/web/app/account/learning-library";
import { LearningWorkspace } from "../../apps/web/app/learning-workspace";
import type { CourseRelease, Curriculum } from "../../apps/web/lib/course-release";
import manifest from "../../content/customer-churn/v1.0.0/manifest.json";
import catalog from "../../content/customer-churn/demo-catalog.json";
import preparation from "../../content/customer-churn/v1.0.0/lessons/preparation.json";

const release = manifest as CourseRelease;
const course = catalog[0];
const checkpoint = release.checkpoints[1];
const curriculum: Curriculum = {course:release.course, parts:release.checkpoints.map(part => ({
  ...part, lessons:part.id === checkpoint.id ? preparation.map(({id,title}) => ({id,title})) : []
}))};

async function markComplete(form:FormData) {
  "use server";
  if (form.get("checkpoint") !== checkpoint.id) throw new Error("Invalid fixture checkpoint");
  const jar = await cookies();
  jar.set("phase5c_fixture_complete", "1", {httpOnly:true,sameSite:"strict"});
  redirect("/?fixture=workspace#completion");
}

export default async function Fixture({searchParams}:{searchParams:Promise<{fixture?:string}>}) {
  const {fixture}=await searchParams;
  const jar = await cookies();
  const done = jar.get("phase5c_fixture_complete")?.value === "1";
  const paid = course.checkpoints.filter(item => !item.preview);
  const full = fixture === "finished";
  const selected = full ? paid : paid.slice(0,1);
  const account = {
    userId:"isolated-fixture", email:undefined, checkoutMode:"simulation" as const,
    budget:undefined, available:"0", earnings:undefined, pudgeEarnings:undefined,
    progress: (full ? paid : done ? selected : []).map(item => ({checkpointId:item.id,completed:true})),
    activity:fixture === "pending" ? [{
      purchaseId:"10000000-0000-4000-8000-000000000001",courseId:course.id,status:"pending" as const,
      pendingReason:"queued",feeState:"not_yet_known" as const,feeShannons:null,receiptId:null,
      createdAt:"2026-01-01T00:00:00Z",principalShannons:"4000000",referencePriceCents:"400",
      mode:"simulation" as const,title:course.title,slug:course.slug,item:"Exploratory data analysis",checkpointId:null
    }] : [],
    library: fixture === "unavailable" ? undefined : fixture === "pending" ? [] : [{
      courseId:course.id,title:course.title,fullCents:course.fullCents,fullShannons:course.fullShannons,
      catalogVersionId:"fixture",fullCoverage:full,referenceCreditCents:full ? "1200" : "300",
      settlementCreditShannons:full ? "12000000" : "3000000",receipts:[],
      checkpoints:selected.map(({id,title}) => ({id,title,assetIds:[]}))
    }]
  };
  if (fixture === "workspace")
    return <LearningWorkspace curriculum={curriculum} course={course} checkpoint={checkpoint}
      account={account} access="allowed" lessons={preparation} resources={[]}
      result={done ? "saved" : undefined} complete={markComplete} />;
  return <><h1>My learning</h1><LearningLibrary curriculum={curriculum} account={account} courses={catalog} /></>;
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
    "3234",
  ],
  { cwd: root, stdio: "inherit", windowsHide: true, env },
);
child.on("exit", (code) => {
  process.exitCode = code ?? 1;
});
