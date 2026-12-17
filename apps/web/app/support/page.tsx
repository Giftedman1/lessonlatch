import { FragmentLink as Link } from "../fragment-link";

export const metadata = { title: "Support, terms and privacy" };

export default function Support() {
  const mailbox = process.env.LESSONLATCH_SUPPORT_EMAIL ?? "";
  const contact =
    /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(
      mailbox,
    )
      ? mailbox
      : null;
  return (
    <div className="stack">
      <header className="panel stack">
        <h1>LessonLatch support</h1>
        <p>Find help with purchases, course access, and your account.</p>
      </header>
      <section id="payments" className="panel stack">
        <h2>Payments and course access</h2>
        <p>
          LessonLatch sponsors eligible CKB Testnet purchases within a 0.15 CKB
          allowance per learner and a shared 10 CKB limit. The allowance does
          not automatically renew. Review the reference price and maximum
          routing fee before confirming a purchase.
        </p>
        <p>
          If a payment is under review, keep the payment reference and check
          your purchase history before confirming again. Courses you already own
          remain available from My learning while checkout is paused.
        </p>
        <Link href="/account#history">Open purchase history</Link>
      </section>
      <section id="terms" className="panel stack">
        <h2>Terms of use</h2>
        <p>
          Use your own account. Keep your password private. Educators may
          publish material they have permission to distribute. LessonLatch may
          moderate courses or accounts to protect learners and educators.
        </p>
        <p>
          Sponsored Testnet CKB is available only for eligible LessonLatch
          purchases. It cannot be withdrawn or transferred by learners.
          Reference prices and educator allocations describe Testnet activity.
        </p>
      </section>
      <section id="privacy" className="panel stack">
        <h2>Privacy</h2>
        <p>
          LessonLatch uses account identifiers, course ownership, purchases,
          payment references and learning progress to sign you in, deliver
          courses, and reconcile payments. Educator profiles and approved course
          materials are visible through the catalogue. Paid resources require
          authorization.
        </p>
        <p>
          When requesting help, share only the information needed to identify
          the issue. Keep passwords and other credentials private.
        </p>
      </section>
      <section id="contact" className="panel stack">
        <h2>Account help</h2>
        <p>
          Signed-in learners can change their password in account security.
          Automated email recovery is currently unavailable.
        </p>
        {contact ? (
          <a href={"mailto:" + contact}>Email LessonLatch support</a>
        ) : (
          <p>
            Use the contact channel provided by your LessonLatch organizer for
            account or access issues.
          </p>
        )}
      </section>
    </div>
  );
}
