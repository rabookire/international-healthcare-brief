# International Healthcare Brief · map and market research

## Bermuda joint program

Checked the packaged tracker for `803f4748ed5ccd43ca19f608796f27ba21239c7d` in Chromium at 1440×900, 1440×1024, 390×844, 320×720 and 720×450 at 2× device scale. Screenshots showed the program name in the tracker and timeline without horizontal overflow. Both institution filters returned the same agreement and linked News item with the program query. The record drawer retained two institution links. Keyboard and emulated touch checks exercised the drawer, focus return and article destination, with the popup intercepted. No production or physical device checks.

## Shared agreement tracker

Checked the local packaged reader at `251a2a2ee75fd523c4a6251d5988a7390b3d046e` in Chromium at 1440×900, 1440×1024, 390×844 and 320×720, plus a 720×450 viewport at 2× device scale for reflow. Inspected screenshots. The single-institution tracker omits the institution total. Dana-Farber and Mass General Brigham share one Bermuda Cancer and Health Centre row. The linked date opens the article and the row opens history.

Checked keyboard and emulated touch activation, focus return, combined institution, region, market and activity filters, reload, back and forward, Bermuda comparison, Kazakhstan News and a non-operational deep link. No page errors or horizontal page overflow in the sampled views. The popup destination was intercepted for the navigation test. A separate HTTP request returned the BCHC article and confirmed its description of the alliance. Physical devices, native browser zoom and production were outside this check.

## December 30, 2026 · News filters · PR #12

Reviewed staged Chromium screenshots at 1440, 390 and 320 CSS pixels for revision `28a5083`. Dates stay aligned across filters. Conference roles stack on narrow screens and source links remain separate. Checked all five News views under a subdirectory at 1440×900, 1440×1024, 390×844, 320×800 and 720×450 with reduced motion. Escape restored focus to the history control. No horizontal overflow, page errors or HTTP failures appeared in those checks. Mobile widths and touch were emulated. Physical devices and screen readers were outside this pass.

## December 28, 2026 · reader 2026-12-28.2

- Tested the staged GitHub Pages subdirectory in Chromium at 1440, 390 and 320 CSS pixels. Retested the homepage filters, keyboard and touch navigation, comparison, clinical research, updates, source links and demand downloads.
- Opened the Rush agreement from UAE activity. Checked that the virtual care timeline isolates the NMC pilot and that the source index leads back to its dated evidence. Followed the opt-in exit link from Transactions and the audited filing from the source index to the same Mayo record. Checked both Bermuda payer drawers and source links.
- Fixed singular update counts and clarified the original agreement date on an exited venture. Repeated the affected journeys at all three widths. No page errors, local resource failures, page overflow or axe WCAG 2.0/2.1 A/AA violations appeared in the sampled states. Mobile tests used emulation. Physical devices, screen readers and production rendering remain unverified.

## December 28, 2026 · reader 2026-12-28.1

- The first Kazakhstan rendering showed zero institutions above a signed agreement. The header now identifies the absence of matching operational records. Reported dates appear beside an agreement without assuming its signing day. Markets with one payer route or one institution use singular labels.
- The source drawer links to activities that cite the same URL. Large directories collapse behind a single count. The China directory returns to the existing Mayo record. No records or controls were added to the homepage.
- Rechecked the packaged build under the project subdirectory at 1440, 390 and 320 CSS pixels in Chromium. Tested touch emulation, keyboard dismissal and focus restoration, source drawers, multiple periods and downloaded figures. Checked the Kazakhstan, Bahamas, Chile, China, Cayman and Turks and Caicos paths, plus all three map filters and existing reader destinations.
- No uncaught page errors, failed local resources, horizontal page overflow or axe WCAG 2.0/2.1 A/AA findings were observed in the sampled states. These are automated and emulated checks. Physical devices, screen-reader behavior and production rendering remain unverified.

## December 27, 2026 · reader 2026-12-27.4

![Browser-rendered desktop homepage](docs/verification/research-reader/explore.png)

[Phone layout](docs/verification/research-reader/phone.png) · [Featured comparison at 320 px](docs/verification/research-reader/chart.png)

Chromium rendered the actual package. The full-width comparison uses the green design reference at 1487 × 1058 pixels and a screenshot at 1486 × 1058 CSS pixels with device scale 1. The one-pixel difference required no rescaling. The phone capture uses 390 × 844 CSS pixels at device scale 1. The chart image shows the component at a 320px viewport.

- Earlier dark surfaces and low-contrast labels made the map difficult to read. Light surfaces, opaque label backgrounds and the green scale passed the targeted axe color contrast check. Tested light and dark browser preferences, including map labels and hover states.
- The duplicated view switch and record controls were removed. Three filters remain. The market directory opens from Market. Briefs reveal the sources for one finding through a single labeled button. Focus returned on dismissal.
- Checked keyboard and emulated touch at 1440, 720, 390 and 320px widths, including cluster lists and isolation of the expanded map. No horizontal page overflow occurred in the sampled layouts. The 720px reflow check is a proxy for a 1440px viewport at 200% zoom.
- Tested the market, institution and activity filters, evidence selection, comparison, clinical view, spotlight source drawer, selected reporting year and direct publisher links. No uncaught exceptions, browser console errors or HTTP failures were observed on the journeys checked.
- The initial digest used hardcoded labels. It now takes headlines from the corresponding events and reads program, period, figures and source IDs from reviewed metrics. The 320px chart retains the period, authority, units and source access.

No unresolved P0, P1 or P2 visual issue was observed within this pass. Physical-device gestures, actual browser zoom, assistive technology and the deployed site require separate checks.

final result: passed

---

# International partnerships reader redesign — October 22, 2026

Historical October result was blocked.

October 23 resumption: the exact PR source was restored in a fresh environment; all 78 automated tests, formatting and packaging passed again. Cloud Chrome remained unable to reach the preview (connection refused on localhost; `ERR_BLOCKED_BY_CLIENT` on the environment host route). No final rendered screenshot or visual pass was obtained. See [the resumption record](docs/verification/pr4-resume/README.md). The earlier failed preview observations below remain historical context.

## Source of visual truth

Approved Markets option 1: institution-led briefing, grouped concise activities, small location inset and supporting developments. The selected concept is `exec-8ff303eb-b0ff-43ba-8c73-8124e46cd32a.png` from the review conversation (first displayed Markets concept). It is a design reference, not a factual geography or dataset source. The implementation follows the user's additional instruction to remove the concept's oversized headings, questions and boilerplate. Institution profiles retain the previously approved map-left/developments-right direction.

The global map uses actual Natural Earth geometry, conservative approximate anchors and one shared current-eligibility rule. New icons are official Feather assets under the existing MIT license. Polished institution text names are used because permissible official logo assets were not established; no invented marks or implied endorsement.

## Browser evidence and release gate

Intended observations: desktop 1440×900/1024, mobile 390×844, 320px and 200% zoom. The shell could not bind its preview socket. An alternative runtime reported a loopback listener, but opening its Chrome preview produced no usable observation before interruption. Browser-rendered final screenshots, console inspection, viewport measurements and source/implementation comparison were not obtained.

No full-view or focused-region comparison, real-touch validation or screen-reader pass is claimed. Earlier release screenshots are historical and cannot verify this candidate. Keep the PR draft until the real-browser journeys in VERIFICATION.md are completed. Generated concepts and jsdom output are not implementation screenshots.

## Source-review iterations

A fresh read-only reviewer identified and implementation corrected: hidden mobile List evidence; focus moving to another country after regrouping; stale selected cluster state; invisible Markets compare choices; country-scoped comparisons showing extra covered markets; missing secondary-match explanations; shifting compare slots; covered-market selection reverting to primary geography; cluster Escape handling. Dedicated regressions cover these interactions. This is code/DOM review, not a visual pass.

## Fidelity surfaces still requiring observation

| Surface | Implemented | Outstanding |
| --- | --- | --- |
| Layout | Compact top filters, 72% global map, readable activity rail, institution-led Markets, aligned comparison columns | Actual top offset, useful map height, wrapping, mobile/reflow overflow |
| Typography | Readable body and 20–24px comparison headings with existing Georgia/Arial family | Actual size hierarchy, text density and long names |
| Color/geography | Neutral teal clusters, quiet land and boundaries, persistent encoding legend | Dense-region readability, contrast, selected/focused countries |
| Assets | Actual geography and official Feather icons; institution text names | Loading, optical sizing and subdirectory paths |
| Interaction | Shared filters, URLs, accessible list, evidence dialog, clustering, expansion and keyboard paths | Browser focus, pointer/touch/pinch, accessibility tree and real device behavior |

Automated checks: 28 Python and 50 JavaScript tests pass; 24 projections agree. Formatting and static packaging are recorded in VERIFICATION.md. These are structural checks only. This source candidate has not been merged or deployed.
