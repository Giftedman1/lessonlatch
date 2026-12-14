import { browserSimulation } from "../../../../../lib/simulation";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ purchaseId: string }> },
) {
  return browserSimulation(request, "purchase", (await params).purchaseId);
}
