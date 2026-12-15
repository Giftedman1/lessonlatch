import { marketplaceEnabled } from "../../../../lib/public-auth";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { serverSupabase } from "../../../../lib/supabase";
import { simulationQuery } from "@lessonlatch/database/connection";
import { purchaseStatus } from "../../../../lib/purchase-view";
import { PaymentTracker } from "./tracker";
import { readCatalog } from "../../../../lib/catalog";
export const dynamic = "force-dynamic";
export const metadata = { title: "Payment status" };
export default async function PaymentPage({
  params,
}: {
  params: Promise<{ purchaseId: string }>;
}) {
  const { purchaseId } = await params;
  if (!z.uuid().safeParse(purchaseId).success) notFound();
  const client = await serverSupabase();
  const user = client ? (await client.auth.getUser()).data.user : null;
  if (!user) redirect("/sign-in");
  let order: unknown;
  try {
    if (marketplaceEnabled()) {
      const result = await client?.rpc("market_purchase_status", {
        purchase: purchaseId,
      });
      if (result?.error) throw new Error("Status unavailable");
      order = result?.data;
    } else order = await simulationQuery("purchase", [user.id, purchaseId]);
  } catch {
    return (
      <p role="alert" className="notice warning">
        Payment status is temporarily unavailable. Keep this page and check
        again without submitting another payment.
      </p>
    );
  }
  const parsed = purchaseStatus.safeParse(order);
  if (!parsed.success) notFound();
  const { courses } = await readCatalog();
  const course = courses.find((item) => item.id === parsed.data.courseId);
  return (
    <PaymentTracker
      initial={parsed.data}
      title={course?.title}
      courseHref={course && "/courses/" + course.slug}
    />
  );
}
