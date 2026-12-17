# LessonLatch submission draft

## Project summary

LessonLatch is a course marketplace for buying one useful checkpoint before committing to a full course. Learners can start with a free preview, pay for a checkpoint and apply that purchase toward full ownership. Access and receipts persist across sessions. Educators author structured courses, submit them for moderation and track attributed earnings.

## Audience and validation

The initial audience is portfolio-focused learners and independent educators who teach analytics and technical subjects. A useful pilot would test demand for standalone checkpoints on one realistic portfolio course, track preview-to-checkpoint conversion and interview learners who choose to upgrade or stop. Educator interviews should test authoring effort, moderation turnaround and willingness to offer individual checkpoints. These are proposed validation steps. The submission makes no claim about customer interviews, revenue or traction.

## Why Fiber

Fiber lets the marketplace test small purchases using an already funded private payment channel. The learner authorizes the purchase price in the app. The platform sponsors eligible Pudge Testnet charges. The payment worker acquires a one-time invoice permit and send permit. The app compares the merchant’s paid invoice and payer’s success evidence for the same persisted hash. Confirmed merchant settlement unlocks content and creates the receipt. Neither a learner wallet nor mainnet funds are required for the demonstrated checkout.

## Technical stack and evidence

Netlify hosts the Next.js app. Supabase handles authentication, Postgres row-level access and private course resources. Railway houses the separate payer and merchant Fiber v0.10.1 services and a payment worker. RPC is private, machine database access is scoped and wallets stay within their respective services.

The verified Railway channel used a 300 CKB Pudge funding transaction. The hosted marketplace settled one $2 checkpoint and the $3 Learn-to-Own upgrade on this channel. Both routing fees were zero. The two purchases left a $5 course credit, full ownership of both checkpoints and a 0.10 CKB sponsored allowance. QA content was delisted with settled ownership and receipts retained. [Hosted funding and settlements](SETTLEMENT_EVIDENCE.md)

The original 94-second MP4 shows earlier screens, labelled checkout fixtures and historical local-node Fiber operation. Use the hosted evidence alongside it. Three separate archived local Fiber transactions cover checkpoint, upgrade and direct full-course purchasing. [Video](LessonLatch-Hackathon-Product-Demo.mp4) · [Historical evidence](HISTORICAL_FIBER_SETTLEMENTS.json)

## Judge walkthrough

Open either published course and try the free preview. Register as a learner, then review a checkout quote when sponsorship is available. Checkout has no scheduled end. Each eligible learner can spend up to 0.15 CKB across courses, within the shared 10 CKB ceiling. The existing allowance and shared budget do not automatically replenish. When checkout is paused or sponsorship is exhausted, the verified hosted receipts and video remain available for review. [Public testing guide](PUBLIC_TESTING_GUIDE.md)

The signup journey opens My learning automatically. In a separate signed-out browser profile, try educator registration and save the onboarding profile. My courses and Sales and earnings are available as soon as the educator dashboard opens.

## Go-to-market and roadmap

Start with an instructor-led portfolio course pilot and a beginner Fiber workshop. Recruit through educators’ existing learner cohorts and relevant communities. Compare completion, refunds or support requests, and repeat purchases with course-only alternatives. Add user research, learner and educator discovery, and reliable production account recovery before considering a mainnet product. The current educator revenue allocation is illustrative. Mainnet, payouts, custody for learners, and educational video delivery are deferred.

## Founder-supplied fields

- Team name and actual members, with their roles and contributions.
- Research interviews or evidence the founder can substantiate.
- Organizer-verified GitHub identities for access to the private repository.
- Any documented eligible AI allowance claim.

Use the [live website](https://lessonlatch.netlify.app) and [private repository](https://github.com/Giftedman1/lessonlatch). Submit from the founder account after review. No submission has been sent. [Official organizer requirements](https://talk.nervos.org/t/show-me-the-use-case-fiber-network-product-hackathon-announcement/11371#deliverables-11)
