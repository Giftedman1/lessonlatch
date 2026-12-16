import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { promisify } from "node:util";

const [docker, container, mode] = process.argv.slice(2);
if (!docker || !/^lessonlatch-phase7-auth-[a-f0-9]{8}-db$/.test(container))
  throw Error("An isolated Phase 7 fixture database is required");
const execute = promisify(execFile);
async function sql(query) {
  const { stdout } = await execute(
    docker,
    [
      "exec",
      container,
      "psql",
      "-X",
      "-q",
      "-A",
      "-t",
      "-v",
      "ON_ERROR_STOP=1",
      "-U",
      "supabase_admin",
      "-d",
      "postgres",
      "-c",
      query,
    ],
    { timeout: 15000, windowsHide: true },
  );
  return stdout.trim();
}

const buyerIds = [randomUUID(), randomUUID()];
const requestKeys = [randomUUID(), randomUUID()];
await sql(`
  insert into auth.users(id,email) values ${buyerIds.map((id) => "('" + id + "','" + id + "@fixture.invalid')").join(",")};
  insert into lessonlatch.programs(name,mode,genesis,payer_identity,merchant_identity,channel_id,global_settled)
    select 'Prior exposure fixture','pudge','other-fixture-genesis','other-payer','other-merchant','other-channel',
      1000000000-2001000-amount from lessonlatch.pudge_exposure where single;
  update lessonlatch.market_worker_readiness set observed_at=clock_timestamp();
`);
const asBuyer = (id) =>
  "set role authenticated; set request.jwt.claim.sub='" + id + "';";
const quoteIds = await Promise.all(
  buyerIds.map(async (buyer) => {
    if (mode !== "fixed-price")
      await sql(
        asBuyer(buyer) +
          "select public.market_authorize_budget(15000000,true);",
      );
    return sql(
      asBuyer(buyer) +
        `select public.market_quote(c.id,k.id)->>'quoteId'
    from public.market_content('fiction-workshop') manifest
    cross join lateral (select (manifest->>'id')::uuid id) c
    cross join lateral jsonb_array_elements(manifest->'parts') p
    cross join lateral (select (p->>'id')::uuid id) k
    where p->>'title'='First scene';`,
    );
  }),
);
for (const id of quoteIds) assert.match(id, /^[0-9a-f-]{36}$/);
await sql(
  "update lessonlatch.market_worker_readiness set observed_at=clock_timestamp();",
);
const results = await Promise.all(
  quoteIds.map(async (quote, index) => {
    const raw = await sql(
      asBuyer(buyerIds[index]) +
        "select public.market_confirm('" +
        quote +
        "','" +
        requestKeys[index] +
        "',true);",
    );
    return JSON.parse(raw);
  }),
);
assert.equal(results.filter((result) => result.status === "pending").length, 1);
assert.equal(
  results.filter((result) => result.error === "global_limit").length,
  1,
);
assert.equal(
  await sql("select amount from lessonlatch.pudge_exposure where single;"),
  "1000000000",
);
console.log(
  "Concurrent marketplace confirmations admitted one fee-inclusive reservation at the shared cap.",
);
