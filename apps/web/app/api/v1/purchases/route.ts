import { marketplaceEnabled } from "../../../../lib/public-auth";
import { sponsoredCheckout } from "../../../../lib/sponsored-checkout";
import { browserSimulation } from "../../../../lib/simulation";

export function POST(request: Request) {
  if (marketplaceEnabled()) return sponsoredCheckout(request, "confirm");
  return browserSimulation(request, "confirm");
}
