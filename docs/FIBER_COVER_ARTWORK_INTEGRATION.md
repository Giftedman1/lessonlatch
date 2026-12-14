# Fiber cover artwork integration

Use the connected-folios concept and approved brand palette in the [creative brief](FIBER_COURSE_ARTWORK_BRIEF.md). The founder commissions and approves the final visual and its usage rights separately. The neutral Open folios fixture stays out of the final registration.

| Deliverable | Exact requirement |
| --- | --- |
| Editable master | Supply a layered source at 1920 × 1080 or larger with an uncropped 16:9 layout. Supply the creator, rights grant, and any license and attribution details separately. Keep editable originals outside the web public folder. |
| Runtime cover | Approved `apps/web/public/course-artwork/fiber-payment-channels.webp`, 960 × 540, sRGB, optimized WebP, target ≤120 KB (hard review threshold 160 KB). Link `/course-artwork/fiber-payment-channels.webp` in the approved course's `profile.artwork.source`. Record the approved binary SHA-256 in the publication handover. |
| Small review export | 480 × 270, WebP, target ≤60 KB. Used for visual or performance inspection. There is only one artwork source in the current registry, so the runtime will derive responsive renditions from the 960 × 540 source. |
| Alternate editorial crop | Optional 640 × 480 WebP, target ≤90 KB, for review or submission artwork only. The current course UI uses the same 16:9 source for the detail hero, catalogue and secondary cards. |
| Crop and text | Keep both endpoints and the open document inside the central 70% of the frame. Check the real 16:9 source at 390 px and 1440 px, the catalogue's contained thumbnail, and the smallest account and educator rendition. Keep title and any meaningful label in HTML. Do not bake text, live telemetry, trademarks implying endorsement or protected lesson bytes into the cover. |
| Accessibility | Decorative beside the adjacent HTML course title. Keep `alt=""` in the existing artwork renderer and omit a redundant label. If an approved design introduces essential information, provide equivalent nearby HTML. |

Phase 5G.5B moved captions to the course artwork profile. Customer Churn keeps “Telecommunications portfolio project” and the unpublished Fiber profile omits a caption. Recheck both details with the approved cover in the publication branch. The current renderer takes only one local image and the special telecom artwork variant belongs to Customer Churn. Phase 5G.5C verified the supplied final 960 × 540 sRGB WebP at 20,198 bytes and wired it only into the proposed Fiber registration. The original renderer still provides responsive output and decorative empty alt text; the supplied 480 px, 4:3 and source files remain outside the runtime asset path. [Artwork review](PHASE5G5C_ARTWORK_INTEGRATION.md)
