import { verifyMerchantStdin } from "../apps/worker/src/pudge";

try {
  await verifyMerchantStdin();
  console.log(
    "Verified the fixed merchant stdin-to-loopback RPC with node_info.",
  );
} catch {
  console.error("Merchant stdin-to-loopback preflight failed.");
  process.exitCode = 1;
}
