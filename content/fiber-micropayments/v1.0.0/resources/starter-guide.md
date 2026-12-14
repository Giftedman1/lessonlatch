# Offline starter · pay-per-use resource library

Use Node.js 22.23+ with its built-in SQLite module. Once Node.js is available, the exercise uses only built-in modules. It needs no dependency install, network, Docker, account or tokens. Put the downloads into a fresh local folder. Copy or rename **Offline application reference (TXT)** to `starter.mjs` and **Offline application tests (TXT)** to `starter.test.mjs`. Keep them together.

```text
node --disable-warning=ExperimentalWarning starter.mjs
node --disable-warning=ExperimentalWarning --test starter.test.mjs
```

Expected lines after the demonstration:

```json
{"mode":"simulation","stage":"under review","access":false,"reserved":3001000,"settled":0}
{"mode":"simulation","stage":"settled","access":true,"otherAccount":false,"reserved":0,"settled":3000400}
```

Read the schema first. The project creates the order from a server-defined offer, checks the fee-inclusive limit and commits the synthetic payment identity before a one-use send-state transition. Test the offline adapter directly. The function `simulatedPaid` mimics a trusted merchant observation for teaching; a production app would query the merchant privately and bind the result before calling its settlement routine.

Exercises:

1. Add another resource priced at 2,990,000 and show whether it fits beside the existing reserved order before the fee is final. Answer: 3,001,000 + 2,991,000 = 5,992,000, within 6,000,000.
2. Add a progress table independent of grants. Write a test demonstrating that viewing a resource or marking it complete never authorizes another purchase.
3. Replace one test's fake merchant status with Received. Verify the resource stays locked. Record the distinction between authorization, confirmation and spending.

The demo uses temporary local SQLite databases it creates, never existing course databases. It does not include an Internet API, production auth, a Fiber transport, secure custody or a multi-instance worker. The simulated merchant observation is a trusted test input and the ledger does not issue legal or fiscal receipts. Run tests on a copy if you change the exercise.
