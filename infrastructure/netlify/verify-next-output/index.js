import { existsSync, readdirSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";

const privatePath =
  /(^|\/)(server|content|course-packages|protected)(\/|$)|(^|\/)(\.env[^/]*|required-server-files\.json)$|\.(map|nft\.json|pem|key|sqlite|db|csv|xlsx|pbix|pptx|pdf|zip)$/i;

function inspectStaticInventory(publish) {
  const entries = readdirSync(publish, {
    recursive: true,
    withFileTypes: true,
  });
  const paths = entries
    .filter((entry) => !entry.isDirectory())
    .map((entry) =>
      relative(publish, join(entry.parentPath, entry.name))
        .split(sep)
        .join("/"),
    );
  if (
    paths.length === 0 ||
    entries.some((entry) => entry.isSymbolicLink()) ||
    paths.some((path) => privatePath.test(path))
  )
    throw new Error(
      "OpenNext static inventory is empty or contains restricted artifacts.",
    );
  return {
    files: paths.length,
    clientAssets: paths.filter((path) => path.startsWith("_next/static/"))
      .length,
  };
}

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

  let inventory;
  try {
    inventory = inspectStaticInventory(publish);
  } catch {
    utils.build.failBuild(
      "OpenNext static inventory is unreadable, empty or contains restricted artifacts.",
    );
    return;
  }
  console.log(
    "Verified OpenNext static output, SSR handler, and Proxy handler.",
    JSON.stringify(inventory),
  );
}
