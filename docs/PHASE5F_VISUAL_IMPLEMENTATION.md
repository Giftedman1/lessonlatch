# Phase 5F.3 · Final visual implementation

The approved Editorial Learning Commerce direction is implemented. Open folios is the homepage hero, Case file uses the existing public course sample, and Decision path presents the published portfolio outcomes. Authentication now leads with the form. The marketplace remains broad, with Customer Churn Analysis as its first published course.

## Changes by experience

| Experience | Implementation |
| --- | --- |
| Homepage | Kept the two-line desktop headline, prioritized searchable course discovery, gave the hero a responsive crop, and presented the real workspace alongside Preview, keep, build. Kept the interactive ownership demonstration and existing measured Testnet evidence. |
| Catalogue and course | Used matching Case file treatments on the catalogue and course page. Introduced a compact treatment for library and educator rows, with full titles available in HTML. The course’s Decision path uses existing portfolio deliverables. |
| Learner and workspace | Promoted the next eligible action, consolidated repeat artwork and progress, and distinguished current checkpoint from current lesson. Preserved previous and next navigation, checkpoint-level progress and the existing resource authorization paths. |
| Checkout and account | Put itemized price and coverage before the confirmation button in the normal dialog flow. Removed decorative artwork from the quote. Tightened account sections, payment steps and receipts while preserving reference USD, routing fee disclosure, CKB units and payment states. |
| Educator | Reflowed revenue at 320 px with explicit visible units and stacked figure groups. Kept verified Testnet settlement and historical simulation separate, with distinct unavailable and empty states. |
| Authentication and shared UI | Centered sign-in and registration around the form, removed domain-specific artwork, and refined shared navigation, search, footer and progress indicators. |

## Changed source inventory

Paths below are relative to `apps/web/app`.

| Area | Files |
| --- | --- |
| Discovery and artwork | `page.tsx`, `discovery.css`, `discovery-course-card.tsx`, `course-artwork.tsx`, `course-artwork.css`, `courses/course-details.tsx`, `course-discovery.css`, `course-ownership.tsx`, `ownership-demo.tsx` |
| Learner and workspace | `account/learning-library.tsx`, `account/learning-library.css`, `account/spending-budget.tsx`, `lesson-reader.css` |
| Checkout and receipts | `checkout-summary.tsx`, `simulated-checkout.tsx`, `account/purchase-experience.css` |
| Educator | `educator/dashboard.tsx`, `educator/educator.css` |
| Shared and auth | `globals.css`, `sign-in/screen.tsx` |
| Responsive artwork | Six AVIF and WebP variants under `apps/web/public/ledger/open-folios-*` |

## Phase 5F.1 refinement register

| ID | Status | Resolution and remaining verification |
| --- | --- | --- |
| F01 | Implemented | Itemized price, maximum fee, cap and coverage precede the normal-flow confirmation control. |
| F02 | Implemented | The cap remains emphasized in the quote. Removed the sticky footer. Physical device and assistive-technology checks are assigned to 5H. |
| F03 | Implemented | Narrow financial rows display complete currency values and visible labels for each reporting mode. |
| F04 | Implemented | Active checkpoint and lesson use different treatments, and mobile curriculum controls have larger targets. Physical devices and assistive technology are assigned to 5H. |
| F05 | Implemented | Open folios replaces the provisional hero treatment, with responsive source selection and crop. |
| F06 | Implemented | Case file and its compact extract use the existing public sample. Checkout no longer repeats the cover. |
| F07 | Implemented | Continuation leads. The library owns the artwork and the ownership and completion summaries. |
| F08 | Implemented | Account sections use tighter spacing with existing anchors and access preserved. |
| F09 | Implemented | Ownership demo, library and spending budget share the progress treatment. |
| F10 | Implemented | More compact payment stages and receipt figures. State vocabulary remains in 5G. |
| F11 | Implemented | Compact course rows, readable revenue and aggregate sales emphasis. Many-course educator density remains in 5H. |
| F12 | Partial | Catalogue grid and cover sizing refined. Many-course sorting and density remain in 5H. |
| F13 | Deferred | Existing copy control remains. Clipboard denial and assistive announcement are assigned to 5H. |
| F14 | Implemented | Form-led sign-in and registration. |
| F15 | Implemented | Shared navigation and search sizing, footer and long-label wrapping. Hardware, zoom and long-data coverage remain in 5H. |
| F16 | Implemented | Empty library retains next action. Full educator outage has a consolidated message and partial outage remains distinct. |
| F17 | Implemented | All existing ownership demo branches retained with the shared progress treatment. The staircase artwork remains outside this implementation. |
| F18 | Implemented | The homepage uses the existing public workspace view. The paid illustration remains in the authorized lesson. |

## Artwork provenance and optimization

The [approved source record](../design/phase5f-creative/ARTWORK_SOURCES.md) identifies the Open folios master and Work in progress reserve. Case file is composed in HTML and CSS from the public preview sample. Existing font families and licensing remain in the application. The original 1536 × 1024 PNG is 2,663,498 bytes. The browser selects from 480, 768 and 1152-pixel exports with AVIF first and WebP fallback. The hero declares intrinsic dimensions and loads eagerly with high fetch priority.

| Width | AVIF bytes / RGB PSNR | WebP bytes / RGB PSNR |
| --- | ---: | ---: |
| 480 | 8,312 / 39.57 dB | 10,916 / 36.95 dB |
| 768 | 21,258 / 38.91 dB | 26,804 / 37.25 dB |
| 1152 | 52,935 / 38.71 dB | 66,166 / 37.55 dB |

[Optimization data](evidence/phase5f-implementation/artwork-optimization.json) describes the numerical comparison. Browser captures show the visible crop at 1440 and 390 px. The size figures describe the asset payload, and layout performance was reviewed locally.

## Review and local preview

- [Screenshot index and paired comparisons](evidence/phase5f-implementation/SCREENSHOT_INDEX.md)
- [Desktop and mobile capture metadata](evidence/phase5f-implementation/capture-index.json)
- [Seven-width layout observations](evidence/phase5f-implementation/layout-observations.json)
- [Browser acceptance results](evidence/phase5f-implementation/BROWSER_ACCEPTANCE.md)
- [Financial and entitlement preservation](evidence/phase5f-implementation/financial-preservation.json)
- Production localhost routes at [Home](http://127.0.0.1:3242/), [Catalogue](http://127.0.0.1:3242/catalogue), [Course](http://127.0.0.1:3242/courses/customer-churn-analysis), [Preview](http://127.0.0.1:3242/preview), [Sign-in](http://127.0.0.1:3242/sign-in), [My learning](http://127.0.0.1:3242/account) and [Educator](http://127.0.0.1:3242/educator). Private screens require the relevant account.
- Production-mode loopback fixtures at [checkout](http://127.0.0.1:3243/?fixture=full) and [educator](http://127.0.0.1:3244/?fixture=unavailable). These generated fixture wrappers skip standalone Next build type validation because their generated TypeScript targets ES2017 and imports application modules with BigInt literals. The actual application passed strict TypeScript and its production build.

## Remaining work

Phase 5G owns copy consistency for access, completion, payment states, expiry, financial units and educator attribution. Decimal CKB entry requires separate approval. Phase 5H owns physical iOS and Android, Safari and Firefox, 200% zoom, text scaling, screen-reader and clipboard coverage, and many-course or long-label fixtures. Resume remains a checkpoint-level learning affordance and lesson completion remains checkpoint-level. See the [refinement plan](PHASE5F_REFINEMENT_PLAN.md) for the full deferred register.
