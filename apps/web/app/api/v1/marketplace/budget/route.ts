import { sponsoredCheckout } from "../../../../../lib/sponsored-checkout";
export function POST(request: Request) {
  return sponsoredCheckout(request, "budget");
}
