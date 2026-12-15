import { execFile } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { FiberFault } from "@lessonlatch/fiber";

// Fixed HTTP/1.0 request to the container's pinned loopback server. Bash uses
// builtins for the request so its content never becomes another process's argv.
export const merchantLoopbackScript = [
  "set -eu",
  "export LC_ALL=C",
  "IFS= read -r body",
  "exec 3<>/dev/tcp/127.0.0.1/8227",
  'printf \'POST / HTTP/1.0\\r\\nHost: 127.0.0.1:8227\\r\\nContent-Type: application/json\\r\\nContent-Length: %s\\r\\nConnection: close\\r\\n\\r\\n%s\' "${#body}" "$body" >&3',
  "unset body",
  "exec cat <&3",
].join("\n");

export function createIssueIdentity() {
  const preimage = randomBytes(32);
  return { preimage, hash: hashPreimage(preimage) };
}

export function hashPreimage(preimage: Buffer) {
  if (preimage.length !== 32) throw new FiberFault("issue_terms");
  return "0x" + createHash("sha256").update(preimage).digest("hex");
}

export function merchantIssueBody(amount: string, preimage: Buffer) {
  if (!/^(3000000|9000000|12000000)$/.test(amount) || preimage.length !== 32)
    throw new FiberFault("issue_terms");
  return encodeMerchantIssueBody(amount, preimage);
}

export function marketMerchantIssueBody(amount: string, preimage: Buffer) {
  if (
    !/^[1-9][0-9]{0,7}$/.test(amount) ||
    BigInt(amount) > 50000000n ||
    preimage.length !== 32
  )
    throw new FiberFault("issue_terms");
  return encodeMerchantIssueBody(amount, preimage);
}

function encodeMerchantIssueBody(amount: string, preimage: Buffer) {
  const head = Buffer.from(
    '{"jsonrpc":"2.0","id":1,"method":"new_invoice","params":[{"currency":"Fibt","amount":"0x' +
      BigInt(amount).toString(16) +
      '","expiry":"0x258","hash_algorithm":"sha256","payment_preimage":"0x',
  );
  const tail = Buffer.from('"}]}\n');
  const body = Buffer.alloc(head.length + 64 + tail.length);
  head.copy(body);
  const digits = Buffer.from("0123456789abcdef");
  for (const [index, byte] of preimage.entries()) {
    body[head.length + index * 2] = digits[byte >> 4]!;
    body[head.length + index * 2 + 1] = digits[byte & 15]!;
  }
  tail.copy(body, head.length + 64);
  return body;
}

export function parsePrivateRpcResponse(stdout: string): unknown {
  try {
    const separator = stdout.indexOf("\r\n\r\n");
    if (separator < 0) throw new Error();
    const headers = stdout.slice(0, separator);
    const body = stdout.slice(separator + 4);
    if (
      !/^HTTP\/1\.[01] 200(?: |\r\n)/.test(headers) ||
      /\r\ntransfer-encoding\s*:/i.test(headers)
    )
      throw new Error();
    const size = /\r\ncontent-length:\s*(\d+)(?=\r\n|$)/i.exec(headers);
    if (size && Number(size[1]) !== Buffer.byteLength(body)) throw new Error();
    const result = JSON.parse(body);
    if (
      result?.jsonrpc !== "2.0" ||
      result.id !== 1 ||
      "error" in result ||
      !result.result ||
      typeof result.result !== "object" ||
      Array.isArray(result.result)
    )
      throw new Error();
    return result.result;
  } catch {
    // Neither RPC errors nor stdout/stderr are exposed to callers.
    throw new FiberFault("private_rpc");
  }
}

export async function merchantStdinRpc(
  composeExec: readonly string[],
  cwd: string,
  body: Buffer,
): Promise<unknown> {
  try {
    return await new Promise((resolve, reject) => {
      const fail = () => reject(new FiberFault("private_rpc"));
      const child = execFile(
        "docker",
        [
          ...composeExec,
          "merchant",
          "/usr/bin/bash",
          "--noprofile",
          "--norc",
          "-p",
          "-c",
          merchantLoopbackScript,
        ],
        { cwd, windowsHide: true, timeout: 3500, maxBuffer: 512 * 1024 },
        (error, stdout) => {
          if (error) return fail();
          try {
            resolve(parsePrivateRpcResponse(stdout));
          } catch {
            fail();
          }
        },
      );
      if (!child.stdin) {
        child.kill();
        return fail();
      }
      child.stdin.once("error", fail);
      child.stdin.end(body, () => body.fill(0));
    });
  } finally {
    body.fill(0);
  }
}
