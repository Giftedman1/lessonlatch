import { spawn } from "node:child_process";
import { cp, mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const root = resolve(".");
const fixture = resolve(".env.phase5d-fixture.local");
const route = "app/api/v1/[operation]/[[...purchase]]";
await mkdir(resolve(fixture, route), { recursive: true });
await cp("apps/web/public/ledger", resolve(fixture, "public/ledger"), {
  recursive: true,
});
await cp("apps/web/postcss.config.mjs", resolve(fixture, "postcss.config.mjs"));
await writeFile(
  resolve(fixture, "next.config.mjs"),
  `
import {fileURLToPath} from 'node:url';
export default {turbopack:{root:fileURLToPath(new URL('../',import.meta.url))},devIndicators:false,
  async rewrites(){return [{source:"/account/payments/:id",destination:"/?fixture=pending"},{source:"/account",destination:"/?fixture=consent"}];}
};
`,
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
  return <html lang="en" className={[brand.variable,ui.variable,figures.variable].join(" ")}><body><main className="shell page stack"><p className="eyebrow">Isolated checkout fixture</p>{children}</main></body></html>;
}
`,
);
await writeFile(
  resolve(fixture, "app/model.ts"),
  `
import catalog from "../../content/customer-churn/demo-catalog.json";
import manifest from "../../content/customer-churn/v1.0.0/manifest.json";
import preparation from "../../content/customer-churn/v1.0.0/lessons/preparation.json";
import analysis from "../../content/customer-churn/v1.0.0/lessons/analysis.json";
import dashboard from "../../content/customer-churn/v1.0.0/lessons/dashboard.json";
export const course=catalog[0];
export const paid=course.checkpoints.filter(item=>!item.preview);
export const title=manifest.course.title;
export const checkpoints=paid.map((part,index)=>({id:part.id,title:part.title,owned:false,lessons:[preparation,analysis,dashboard][index].map(item=>item.title)}));
export const purchaseId="11111111-1111-4111-8111-111111111111";
export const pending={courseId:course.id,purchaseId,status:"pending" as const,pendingReason:"queued",feeState:"not_yet_known" as const,feeShannons:null,receiptId:null,createdAt:"2026-12-13T12:00:00Z",principalShannons:"3000000",referencePriceCents:"300",mode:"pudge" as const};
`,
);
await writeFile(
  resolve(fixture, "app/page.tsx"),
  `
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SimulatedCheckout } from "../../apps/web/app/simulated-checkout";
import { PaymentTracker } from "../../apps/web/app/account/payments/[purchaseId]/tracker";
import { SpendingBudget } from "../../apps/web/app/account/spending-budget";
import { checkpoints, course, pending, title } from "./model";

async function authorize(form:FormData) {
  "use server";
  if(form.get("authorized") !== "yes" || form.get("limit") !== "15000000")
    redirect("/?fixture=consent&budget=rejected");
  (await cookies()).set("phase5d_fixture_consent","1",{httpOnly:true,sameSite:"strict"});
  redirect("/?fixture=consent&budget=saved");
}
export default async function Fixture({searchParams}:{searchParams:Promise<{fixture?:string;budget?:string}>}) {
  const {fixture,budget}=await searchParams;
  const jar=await cookies();
  const consent=jar.get("phase5d_fixture_consent")?.value==="1";
  if(fixture==="pending") return <PaymentTracker initial={pending} title={title} />;
  const upgrading=fixture==="upgrade";
  const individual=fixture==="checkpoint" || fixture==="expired" || fixture==="unavailable";
  const hasConsent=fixture!=="consent" || consent;
  const available=fixture==="insufficient"?"1000000":hasConsent?"15000000":"0";
  return <div className="stack">
    <h1>{title}</h1>
    {fixture==="consent" && <SpendingBudget account={{
      checkoutMode:"pudge",available,budget:{authorized:consent,limit:consent?"15000000":null,
        maximum:"15000000",suggested:"15000000",held:"0",settled:"0"}
    }} result={budget} authorize={authorize} />}
    <SimulatedCheckout courseId={course.id} learnerId="isolated-review" course={{
      title,cover:"/ledger/cohorts.svg",checkpoints:checkpoints.map((item,index)=>({...item,owned:upgrading && index===0}))
    }} email="review-learner@example.invalid" checkpointId={individual?checkpoints[0].id:undefined}
      authorized={hasConsent} available={available} returnTo="/courses/customer-churn-analysis" upgrade={upgrading} />
  </div>;
}
`,
);
await writeFile(
  resolve(fixture, route, "route.ts"),
  `
import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { course, paid, pending } from "../../../../model";

type Stats={quotes:number;confirmations:number;keys:Set<string>;quotesById:Map<string,number>};
const session=new Map<string,Stats>();
async function context(){
  const jar=await cookies();
  const key=jar.get("phase5d_test_run")?.value??"local";
  const kind=jar.get("phase5d_test_scenario")?.value??"checkpoint";
  const stats=session.get(key)??{quotes:0,confirmations:0,keys:new Set(),quotesById:new Map()};
  session.set(key,stats);
  return {kind,stats};
}
export async function GET(request:Request){
  const {stats}=await context();
  if(new URL(request.url).pathname==="/api/v1/purchases")
    return Response.json({quotes:stats.quotes,confirmations:stats.confirmations,distinctKeys:stats.keys.size});
  return Response.json(pending);
}
export async function POST(request:Request){
  const {kind,stats}=await context();
  const payload=await request.json();
  if(new URL(request.url).pathname==="/api/v1/purchase-quotes"){
    stats.quotes++;
    if(kind==="unavailable") return Response.json({error:{code:"checkout_paused"}},{status:503});
    const selected=payload.offer.kind==="checkpoint"?paid.slice(0,1):kind==="upgrade"?paid.slice(1):paid;
    const cents=selected.reduce((sum,item)=>sum+Number(item.cents),0);
    const principal=selected.reduce((sum,item)=>sum+Number(item.shannons),0);
    const expiresAt=Date.now()+(kind==="expired" && stats.quotes===1 ? 2500 : 60000);
    const quoteId=randomUUID();
    stats.quotesById.set(quoteId,expiresAt);
    return Response.json({quoteId,courseId:course.id,uncoveredCheckpointIds:selected.map(item=>item.id),
      principalShannons:String(principal),feeCapShannons:"1000",maxDebitShannons:String(principal+1000),
      referencePriceCents:String(cents),referenceFullCents:"1200",referenceCreditCents:kind==="upgrade"?"300":"0",
      expiresAt:new Date(expiresAt).toISOString(),kind:payload.offer.kind==="checkpoint"?"checkpoint":kind==="upgrade"?"upgrade":"full_course",mode:"pudge"});
  }
  stats.confirmations++;
  const key=request.headers.get("idempotency-key");
  if(!key || payload.accepted!==true || (stats.quotesById.get(payload.quoteId)??0)<=Date.now())
    return Response.json({error:{code:"quote_stale"}},{status:409});
  stats.keys.add(key);
  return Response.json(pending,{status:202});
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
    "3236",
  ],
  { cwd: root, stdio: "inherit", windowsHide: true, env },
);
child.on("exit", (code) => {
  process.exitCode = code ?? 1;
});
