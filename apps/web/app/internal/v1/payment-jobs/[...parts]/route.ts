import { workerSimulation } from "../../../../../lib/simulation";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ parts: string[] }> },
) {
  return workerSimulation(request, (await params).parts);
}
