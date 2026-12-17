import { LearningModel } from "../ledger";
export const metadata = {
  title: "How Learn-to-Own works",
  description:
    "Try a free lesson, buy groups of lessons as checkpoints, and use eligible purchases as credit toward the full course.",
  openGraph: { title: "How Learn-to-Own works | LessonLatch" },
};
export default function HowItWorks() {
  return (
    <>
      <header className="stack">
        <p className="eyebrow">LessonLatch</p>
        <h1>How it works</h1>
        <p className="muted">
          Start with a free preview. A checkpoint is a group of lessons you can
          buy together. Eligible checkpoint purchases reduce the remaining
          course price. LessonLatch sponsors eligible CKB Testnet purchases.
          Prices in USD are for reference. Check the price and maximum routing
          fee before confirming a purchase.
        </p>
      </header>
      <LearningModel />
    </>
  );
}
