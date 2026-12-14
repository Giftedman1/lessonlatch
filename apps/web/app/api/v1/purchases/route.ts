import { browserSimulation } from "../../../../lib/simulation";

export function POST(request: Request) {
  return browserSimulation(request, "confirm");
}
