import { existsSync } from "node:fs";
import { join, resolve } from "node:path";

export function onPostBuild({ constants, utils }) {
  const publish = constants.PUBLISH_DIR;
  const output = resolve("apps/web/.netlify");
  const server = join(
    output,
    "functions-internal",
    "___netlify-server-handler",
  );
  const proxy = join(
    output,
    "edge-functions",
    "___netlify-edge-handler-node-middleware",
  );

  // OpenNext swaps the raw .next directory for CDN assets before this hook.
  if (
    !publish ||
    !existsSync(join(publish, "_next", "static")) ||
    existsSync(join(publish, "server")) ||
    existsSync(join(publish, "required-server-files.json")) ||
    !existsSync(server) ||
    !existsSync(proxy)
  ) {
    utils.build.failBuild(
      "OpenNext did not produce a safe publish directory, SSR handler, and Proxy handler.",
    );
    return;
  }

  console.log(
    "Verified OpenNext static output, SSR handler, and Proxy handler.",
  );
}
