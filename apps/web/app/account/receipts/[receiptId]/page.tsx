import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { receiptSchema, librarySchema } from "../../../../lib/library";
import { readCatalog } from "../../../../lib/catalog";
import { lessonHref, readReleaseById } from "../../../../lib/course-release";
import { serverSupabase } from "../../../../lib/supabase";
import { purchaseActivity } from "../../../../lib/account-data";
import { ReceiptView } from "../../receipt-view";
import { marketplaceEnabled } from "../../../../lib/public-auth";

export const dynamic = "force-dynamic";
export const metadata = { title: "Purchase receipt" };

export default async function ReceiptPage({
  params,
}: {
  params: Promise<{ receiptId: string }>;
}) {
  const { receiptId } = await params;
  if (!z.uuid().safeParse(receiptId).success) notFound();
  const client = await serverSupabase();
  if (!client || !(await client.auth.getUser()).data.user) redirect("/sign-in");
  const market = marketplaceEnabled();
  const response = await client.rpc(
    market ? "market_receipt" : "my_purchase_receipt",
    {
      receipt: receiptId,
    },
  );
  const receipt = receiptSchema.safeParse(response.data).data;
  if (response.error || !receipt) notFound();
  const [library, orders, catalogue, release] = await Promise.all([
    client.rpc("my_learning_library"),
    client.rpc(market ? "market_purchase_activity" : "my_purchase_activity"),
    readCatalog(),
    readReleaseById(receipt.courseId),
  ]);
  const course = catalogue.courses.find((item) => item.id === receipt.courseId);
  const own = librarySchema
    .safeParse(library.data)
    .data?.find((item) => item.courseId === receipt.courseId);
  const history = purchaseActivity
    .safeParse(orders.data)
    .data?.filter((item) => item.courseId === receipt.courseId);
  const order = history?.find((item) => item.purchaseId === receipt.purchaseId);
  let covered: { id: string; title: string }[] | undefined;
  if (order?.checkpointId) {
    covered = [{ id: order.checkpointId, title: order.item }];
  } else if (own?.receipts.includes(receiptId)) {
    // Entitlements point to receipts. Attribute the remaining grants only
    // when every other receipt has a verified individual checkpoint target.
    const others = own.receipts.filter((id) => id !== receiptId);
    const targets = others.map(
      (id) => history?.find((item) => item.receiptId === id)?.checkpointId,
    );
    const known = new Set(targets);
    if (
      known.size === others.length &&
      targets.every(
        (target) => target && own.checkpoints.some((cp) => cp.id === target),
      )
    )
      covered = own.checkpoints.filter((cp) => !known.has(cp.id));
  }
  const part =
    release?.course.id === receipt.courseId
      ? release.checkpoints.find((cp) =>
          covered?.some((item) => item.id === cp.id),
        )
      : undefined;
  return (
    <ReceiptView
      receipt={receipt}
      covered={covered?.map((item) => item.title)}
      purchaseDate={order?.createdAt}
      courseHref={course && "/courses/" + course.slug}
      learningHref={part && release ? lessonHref(release, part.key) : undefined}
    />
  );
}
