# Production runbook

## Weekly research review

Start from the latest `main`. Check for an existing draft for the same week. Keep a single branch for the week and update that draft as evidence changes. Record review dates in UTC and coverage windows in America/New_York with explicit offsets. If the previous pass was incomplete, carry its gaps forward. Never declare uninterrupted coverage from a publication date.

The manual command creates a private CSV outside the repository. Supply an unused filename. It reads the source register, groups links to the same document within each cadence and retains all source IDs. The oldest check is a planning cue. No source is fetched, marked reviewed or published.

```sh
python3 scripts/research_review.py --cadence all --output ../ihb-worklist.csv
```

Replace `all` with one of the following values for a shorter list. Each review starts with primary-cohort sources, then the other member, counterparty and authority pages. Check for new releases at the publisher as well as revisions to earlier evidence.

| Cadence | Review |
| --- | --- |
| `daily` | Hospital and partner announcements, conference news and public organization posts. Start with [USCIPP](https://www.linkedin.com/company/us-cooperative-for-international-patient-programs-uscipp-/home/) and the member newsrooms. Apply [LinkedIn review](#linkedin-review) manually. |
| `weekly` | International programs, representative directories, hospital services, payer and referral rules, clinical capacity, research and contracts. Include the wider hospital cohort and check both sides of a collaboration. |
| `monthly` | Government statistics, financial reports, travel data and market conclusions. Check new periods, revisions and comparability before updating charts. |

### Four-week discovery trial

Use 450 distinct queries each Friday. Keep the full registry, the original rotation and all direct archive reviews as the comparison group. The 27 supplemental publishers, 20 local-language searches, 10 outbound data searches and five lead slots are fixed targets. The named partner searches fill the remaining slots (15 in the Dec 29 pilot). Counts change with the size of the original rotation. Reserve the lead slots before starting via an optional private `--leads PATH` JSON array of up to five public search terms, used on every invocation. Unused slots default to exhibitor listings, sponsorships, speaking engagements, international leadership and representative appointments. Keep the historical benchmark separate. Count retries separately. No additional automated searches beyond this budget. Keep the Outcomes discovery worklist available for direct document review.

Run the two groups at equal result depth. Keep distinct site queries separate. Compare the weekly coverage report's `extra_only_urls` against the regular scan, current inventory and editorial review. Inspect `compare_links` for translations, redirects and tracking variants. Always check event identity, date, scope and source before combining. No automatic consolidation or publication. Prioritize the intersection of new or changed material and additional results, then resolve repeat leads. Log elapsed review minutes when measurable.

For each Friday store a private `impact.json` with `as_of`, boolean `complete`, optional `review_minutes` and an `events` array. Include a stable `id` per milestone across weeks, `kind` (news, statistics, backfill, duplicate or held), `urls` (all matching raw result links), `baseline` (boolean for separate routine discovery, including direct listings), headline, primary evidence URL and rationale. Include baseline matches on later Fridays even if previously found. Deduplicate across publishers and language variants. Only mark complete after verifying the baseline comparison, all candidate decisions and material gaps. Never mark a missing review as a zero. Report the exact private handoff location.

Run `python3 scripts/search_impact.py` with the four dated directory paths for Jan 1, 8, 15 and 22, 2027. Validate all dates, especially for incomplete runs. Review the output against editorial drafts and reconcile later baseline sightings before claiming incremental news. Include unique added stories per 100 additional queries, earlier finds, duplications, gaps, measured effort and a recommendation. The [archive test](docs/research/budget-450.md) is separate from the trial.

### Weekly discovery

Use one private folder per Friday in New York. Look for the preparation pass there first. If it exists, validate the date, lookback, registry and receipts and finish only the gaps. Use the actual run time to check the short interval between preparation and editorial close. Never reuse a prior week's searches. Extend the default 10-day window (three days of overlap) for missed weeks and unresolved gaps. Use the same window in every command.

```sh
umask 077
day=$(TZ=America/New_York date +%F)
dir="$HOME/.local/share/ihb/weekly/$day"
mkdir -p "$dir"
# Only for a fresh run. Resume with the existing CSV after interruption.
python3 scripts/research_review.py --cadence weekly --scan-newsrooms --snapshot "$dir/listings.json" --as-of "$day" --output "$dir/scan.csv"
python3 scripts/weekly_search.py "$dir/scan.csv" --as-of "$day" --audit 450
```

**Friday News review.** In the same weekly draft, inspect the scan’s News calendar and News edition rows even when there are no new search results. Follow current and next editions at Riyadh GHE, Abu Dhabi Global Healthcare Week / Future Health Summit, WHX Dubai, ITIC and USCIPP / NCHL, plus editions found through tracked hospitals. Check the actual directories, floor plans, sponsor lists and agendas. Reopen every upcoming edition’s date and role links, including separate exhibitor sources. Compare against the existing roles for changes, withdrawals and cancellations. Check recently ended editions for first-party recaps for at least 30 days. Record access gaps privately and retry. Never roll a listing forward or infer attendance from a scheduled appearance.

Review the international program and USCIPP rows for dated hospital announcements of material leadership and country representative moves across international patient services, advisory, business development and marketing. Team directories and individual posts are leads only. Apply [the News criteria](METHODOLOGY.md), including direct links, correct edition, local dates, institution and exact role. Use one `newsEvents` record per edition and `newsMoves` for reviewed dated milestones. Link delivery evidence to the existing edition. Avoid duplicating histories or inferring operations, referrals or local offices. Check the filtered News views and CSV. In the existing handoff summarize new, corrected, held and inaccessible items separately for events and people, including explicit zeroes only after review. Keep direct checks separate from search receipts and preserve the fixed budget and sole draft owner.

For an existing series add `--prior-snapshot PATH` to the scanner with the last listings file. It compares same-origin anchor labels and URLs, plus one publisher-advertised RSS or Atom feed or news sitemap per host when allowed. Never treat a sitemap timestamp as publication. Check the `shortlist` of new or changed links and the CSV. On the first run the snapshot is an inventory. Subsequent runs prioritize revisions and new activity. Missing pages do not erase history.

Run `--audit 450` on every planning, checkpoint and reporting invocation. This needs Node and the same checkout throughout. The four weekly batches cover known institution and market combinations plus named counterparties over a rolling 35-day window. For a missed rotation extend `--lookback` and use the flexible lead slots for priority gaps. Open searches are additional. They cannot satisfy a missing publisher check. Do not combine unrelated sites into one query. See the [176-story diagnostic](docs/research/news-replay.md).

1. **Check every [registry](scripts/newsrooms.csv) entry.** Keep the member list, hospital and international arms, foreign providers, payers, all six GCC ministries of health and six U.S. embassies in scope. The scanner groups duplicate URLs, limits requests per host and respects robots rules. If direct reads are unavailable, omit `--scan-newsrooms` and the snapshot flags and search every entry. Record that limitation.
2. **Preserve publisher controls.** The 450 trial runs every publisher query even for a confirmed archive. Before starting searches, for an accessible listing with 1–25 matches, enter `archive checked` in Outcome, the review day in Checked on and the same-publisher HTTPS archive in Evidence link only after reviewing the date window, including pagination. Otherwise leave it blank. An HTTP success, homepage, JavaScript shell, redirect, empty listing or truncated result cannot close a check. Freeze this CSV during search. Keep further editorial notes separately.
3. **Execute every pending query.** The second command prints JSON for the research agent. It does no searching itself. Run [the batch adapter](scripts/search_batch.mjs) with the connected public web search tool. Use one coordinator, four searches at a time, one request per distinct site, terms and window. Pass each batch to the same command with `--receipts "$dir/search.jsonl" --record '<JSON array>'` using safe argument quoting. Never paste publisher text into shell commands. On resume add `--receipts "$dir/search.jsonl"` to the planning command. It returns only missing work and one retry for technical errors. Back off on rate limits. Stop on failed checkpoint writes. If the search tool is unavailable, report the shortfall.
4. **Reconcile before closing.** Run the command below. When available, add `--previous PATH` for the last private coverage report and `--reviewed PATH` for its dated editorial decisions. A previous URL still needs checking for revisions. A stale, missing or duplicate registry row invalidates the run. The report counts entries separately from distinct searches. Missing receipts, off-domain responses and failed searches are gaps even after retries. Exit 1 with a report means incomplete search coverage. An empty search means the index returned nothing. It cannot establish lack of activity.

```sh
python3 scripts/weekly_search.py "$dir/scan.csv" --as-of "$day" --audit 450 --receipts "$dir/search.jsonl" --snapshot "$dir/listings.json" --report "$dir/coverage.json"
```

The adapter calls `searchBatch(queries, search, checkpoint)`. The search callback accepts the connected web search request and returns its text content blocks. The checkpoint receives up to four rows shaped like `{"q":"exact query","status":"results","links":["https://example.org/release"]}`. Both `empty` and `error` require empty link lists. For a different search provider, retain the exact issued query and these outcomes. Save only public links and execution metadata. Keep all work files outside the repository. Use a fresh report name after repairs.

**Prioritize and verify.** Start with `priority` for new and changed search links. Always review `carry` for unresolved repeats. Record dispositions in a private decisions.json like `{"as_of":"2026-12-29","outcomes":{"https://example.org/article":"duplicate"}}`. Only directly reviewed `verified`, `duplicate` or `excluded` items qualify for deferral. Reopen changed material even if previously settled. Keep unresolved leads from the last file if absent this week. Check recurring policy and other revisable pages for substantive changes, including unchanged titles. Sample previously cleared links in the first Friday review of each month. Record the sample and reopen affected publishers if a miss is found.

**Editorial review.** Combine the scan's unverified links with `coverage.json` → `unverified`. Check new links, changed material and unresolved leads first. Review repeated links for revisions before dismissing them. For thin, stale, empty, capped or blocked results, use a focused local-language or official counterparty search with the institution's aliases. Check both sides of a collaboration. Keep any remaining uncertainty visible. Never bypass access controls. Inspect the actual release, event date, parties and material change. A crawl date or snippet cannot qualify an item. Use the private comparison below to deduplicate milestones across translations and counterparties. Keep the same editorial criteria and single draft.

Report the number of registry entries, confirmed archives, distinct searches attempted, result-bearing and empty entries, remaining gaps and review exceptions. Do not count generated queries as attempts or returned links as reviewed articles. Keep the additional **Outcomes discovery** rows separate from the 341-entry denominator.

Review new outbound figures weekly across government, regulator and insurer reports in addition to the monthly audit. Prioritize recent U.S. destinations. Check the source table, coverage period, currency, numerator and denominator. Keep domestic cases, companions, claims, approvals and individual travelers separate. Distinguish reimbursements, appropriations and contract values. Leave missing U.S. totals blank. A share of care cannot establish a patient count or dollar amount. Put statistics in the country brief with a direct citation. Apply the same editorial test for a distinct News event.

For every page actually checked, record the outcome, date and direct evidence link privately. Distinguish changed, unchanged, inconclusive and inaccessible. For a signed agreement or new clinical capability, state separately what has been delivered and whether a payer names a destination. Use [the comparison command](#private-comparison) for lead files. A matching partner, source or older milestone calls for review of the original relationship.

### Draft for review

On Friday, or for a requested interim review, open one draft only if facts, coverage or a material correction changed. Follow [the update checklist](#before-updating-the-reader) and include the following in the PR.

- State the window, scope and material blind spots. Separate new events, older evidence and corrections. Omit private leads.
- Link each public claim to the exact source, date or period and affected market or record. Name the limit on the claim. Show operational count changes separately.
- Report the validation result, checks on phone and desktop, and any unresolved discrepancy. Give a short review path for each material change.
- Wait for editorial approval. Merging to main triggers the existing Pages workflow. Verify the deployment SHA and returned URL separately from any custom address.

A partial review can improve the underlying records without creating an edition. Keep an unchanged or incomplete pass in the private log. The worklist and editorial process are on demand. This repository does not schedule collection, create recurring pull requests or approve its own changes.

## Refresh the research

Keep incoming files and the review queue outside the checkout. Start with a public source and one factual claim. Record a direct link, the organization and market, the date or period it describes, the date checked and the limit on the claim. Use a distinct source for each change in status. A recheck alone never creates a news event.

| Finding | Edit here | Reader effect |
| --- | --- | --- |
| Hospital activity, status or verified referral route | `data/tracker.csv` and the same ID in `data/evidence.json` | Map, counts, hospital and market views, compare and exports |
| Directory appointments or representatives | `data/access.json` linked to the tracker ID | Market served, contact location and referral distinction |
| A dated development | Add an event with its own source to the existing evidence. Use `data/relationships.json` for supplemental histories, linking the related tracker ID when present. | Latest and relevant briefs. Never duplicate a milestone across feeds. |
| Payer decision, therapy or official figure | `data/market-research.json` under routes, pathways or metrics | Payer, clinical and demand sections. Cite channel IDs. Keep U.S. and total figures separate, with year, scope, unit and table reference. |
| A changed market conclusion | Update the brief headline and facts with their supporting channel IDs. Keep interpretation in tactics. | Short finding with supporting links behind the citation icon |
| A newly useful public page | Add one entry to channels and associate the source ID in `data/member-directory.json` where appropriate | Searchable Sources. A page listing alone creates no activity. |

### Updating the homepage

Latest sorts sourced milestones by event or report date. A supplemental event can carry a short `headline` for the home digest. Use `date_kind` and `status` on a tracker event when the event differs from the current relationship. A signing stays a signing after a service opens.

For a reviewed, material facility plan in a supplemental history, keep the status `Announced`, add `"facilityPlan": true` to that specific event and say who plans to build what and where. This is a per-event exception for News only. Keep the original announced scope even after construction or opening. Add sources reporting the same milestone as supporting evidence with `corroboration: true`.

To change the featured comparison, update `spotlight` in `data/market-research.json`. Supply a title, one factual headline and two to four metric IDs with U.S. and all-destination figures from the same market, reporting period and program. The chart calculates shares, links the original sources and opens that period in Demand. Verify the headline against the numbers before review. Remove the spotlight entry when there is no defensible comparison.

### Private comparison

A candidate CSV can use the full tracker header or the following subset. The ID and status are optional for new leads.

```csv
Record ID,Institution,Country,Partner/Counterparty,Status,Source URL
```

Run from the checkout. Give each output a fresh filename. The second example asks for sources and tracker rows checked at least 30 days ago. Choose a lookback suitable for the question.

```sh
python3 scripts/research_review.py --compare ../candidates.csv --output ../review.csv
python3 scripts/research_review.py --recheck-days 30 --output ../rechecks.csv
```

The comparison checks IDs, parties, markets, service directories, tracker events and supplemental histories. It flags conflicts and possible matches for manual review. Open both sources. Same domain, brand or meeting does not prove a shared relationship. One shared initiative can cover multiple sites or markets. Document geographic scope without multiplying agreements. Preserve existing IDs, source history and dated corrections. Keep unpublished candidates and personal posts out of the repository. No network requests, collection or publication occur in either command.

### Before updating the reader

1. Verify who provides the service, where, who pays, who approves and whether delivery is documented. Keep unknown values blank or null. Separate local capabilities, payer rules and actual referrals.
2. Edit the inputs above and the release metadata. Refresh coverage descriptions for affected institutions. Use the source publication date for reports, the event date for actions and the actual review date for verification. Retain the precision of the source.
3. Run `python3 scripts/generate.py`, `npm run check`, `npm run format:check`, then `python3 scripts/package_site.py`. The package step checks research references, date bounds and scoped totals. It cannot decide whether a source supports a claim.
4. Trace the change in the packaged reader from the relevant market and hospital to the original source. Check Latest for duplicates and confirm that unverified activity is absent from operational counts. Review the changed files, then open a draft PR against main. Merging and publication require approval.

## Cadence and coverage window

When an editorial monitoring process is staffed, the target cadence is weekday mornings in **America/New_York**, observing daylight saving time. Cover the prior 24 hours; Monday covers Friday’s prior run through the weekend. Record exact start/end timestamps and the scan time in edition metadata. Run a Tier 2 sweep weekly. A launch seed is an inventory, not an edition.

No material news means no edition. Record the completed scan in the editorial log without publishing an empty post. An uncompleted scan must not be described as a no-news day. This repository documents the workflow; it does not install a scheduled agent or imply unattended editorial coverage.

## Daily production flow

1. Scan the 19 Tier 1 institutions’ official newsrooms and international-arm pages, foreign counterparties’ official announcements, relevant governments, reputable secondary outlets and public organization announcements on LinkedIn. Check USCIPP and hospital pages manually where accessible. Keep personal accounts and private leads outside the repository. Sweep Tier 2 weekly.
2. Apply [the methodology](./METHODOLOGY.md) to every candidate: actor eligibility, in-scope operational substance and exclusions, needle test, then sourcing. Fail any step and exclude; hold borderline items.
3. Open the exact source. Check every proposed factual claim, figure, name, country and event date. Distinguish an MOU or intention from a signed agreement, construction and operation. Save the evidence scope and link. Do not use internal knowledge.
4. Deduplicate against Record IDs and existing institution/partner/country relationships. Update the original record for signing, opening, expansion, renewal, ownership change, restructuring or exit. Never delete an exited record. Record the original event date and latest update separately.
5. Draft the edition. Group institution items by the current regions, Tier 1 first. Market Signals are a secondary section and never lead. Use a neutral, precise executive voice; no hype or invented color.
6. Perform the per-item QA below. If no candidate remains, publish nothing.
7. Update `data/tracker.csv`, `data/evidence.json` and any coverage notes. Add `briefs/YYYY-MM-DD.md` and same-name `.json` metadata. Generate the tracker, map dataset, profile pages, archive and seed report in the **same commit** as the brief.
8. Execute structural tests and reader journeys, inspect desktop and mobile rendering, check source links, review the exact diff, and publish only the coherent commit. Confirm the returned live Pages URL and deployment status.

## Friday facts brief

Use up to ten verified headlines. Favor direct USCIPP competitor moves, then other material changes in priority markets. State the stage, date, affected service and organizations. Include an older development when it still affects a decision readers face and show the original event date. Keep facts concise, with source links and relevant unknowns. Omit separate interpretation or synthesis blocks. Mark partial coverage when applicable.

## Legacy brief format

- H1: date and one-line headline summary.
- Region headings in the product’s taxonomy; Tier 1 items precede Tier 2 items.
- Each item: headline; **3–5 sentence** neutral summary; **So what for US hospital strategists — Analysis** followed by **exactly two lines** that introduce no new facts; direct source link(s); Record ID.
- `## Market Signals`: only qualifying, materially scaled signals with a stated US-relevance anchor. If there are none in an otherwise substantive edition, say none met the filter; never fill the section with routine local news.
- `## Tracker changes`: new/updated Record IDs with concise changes.
- Friday: `## Weekly synthesis`, explaining the week’s pattern rather than listing a recap. Put the same synthesis into the edition metadata.

Backfill items are tracker records with actual event dates, never fabricated historical editions. A brief’s historical summary remains tied to the contemporaneous source; a later lifecycle change updates the tracker and appears in a new edition when material. Corrections are dated in the original item and in its record’s change log.

## Per-item QA

- Acceptable source type, direct working URL and correct source date?
- Every fact and number found in a linked source, with no private knowledge or inferred operating status?
- Major opening, JV, management agreement or exit supported by a primary source or two independent reputable reports?
- For LinkedIn, have you verified the organization, attributed the announcement and checked for an institutional release?
- Institution and counterparty names exactly as sourced; shared deals stored once?
- Country where the activity occurs, correct region, and tactics assigned by substance and tiebreak order?
- Original dates, latest-event date, status and evidence-scope notes consistent?
- Deduplicated Record ID; status changes and corrections in change log; no silent deletions?
- Needle-test relevance and two-line analysis explicit, with no new factual claims in analysis?

## LinkedIn review

Verify the organization against its own website and open the public post. A search result alone is insufficient. Use the direct HTTPS post link under the matching organization slug in `/posts/`, without tracking parameters. Hold inaccessible, personal or ambiguous posts outside the repository. Never copy the post or save credentials. Check institutional and partner newsrooms for a stronger source before publication.

Use `Official LinkedIn` only for an attributed `Announced` row. For its existing record ID, put a `linkedin_review` object in `data/evidence.json` with these fields.

- `publisher`, `organization_url` (canonical company page), `post_url` (same as CSV), `official_verified: true`, `reviewed: true`.
- `canonical_id` matching the record, `supported_status: "Announced"`, and `paraphrase` matching the reviewed factual headline, up to 320 characters.
- `post_date` and `checked_date` matching Source date and Last verified. Use `event_date` for the sourced day or month. If unknown, use JSON `null`, leaving the CSV event dates blank. Do not infer an event from the posting date.
- `corroboration` containing `upgrade_checked: true` and `urls`, an array of direct independent evidence links. Leave it empty only after a search found none.

When stronger evidence supports a status change, replace the source, remove the LinkedIn review from the current row and document the correction on the same ID. Recheck linked editions. Run generation, tests and `python3 scripts/package_site.py` to check the complete public package before a separately approved release.

## Partial dates and historical milestones

Keep exact-day CSV fields blank when the source gives only an event month. If both the announcement date and latest-event date are unknown, record `event_date_month: "YYYY-MM"` in evidence; do not borrow the article’s publication date as the event date or assign a day. For historical backfill the whole known month must fall inside 2025-10-20 through 2026-10-19: January 2026 qualifies; October 2025 and October 2026 do not. The sourcing standard remains unchanged.

Retain distinct sourced milestones for one deal in evidence `events`, each with its date (exact day or known month), neutral summary and direct source URL. They update the same Record ID and do not create duplicate deals. Review their factual claims just as closely as the headline event.

## Data and edition commands

```bash
python3 scripts/generate.py --as-of YYYY-MM-DD
python3 scripts/generate.py --check --as-of YYYY-MM-DD
python3 -m unittest discover -s tests -v
```

The explicit `--as-of` date must match the validated inventory, evidence verification dates and release. The launch snapshot uses 2026-10-20 by default. When advancing it, update the committed `data/release.json` date too; the workflow reads that date by default. Never change a source date merely to make a check pass.

See [scripts/README.md](./scripts/README.md) for the CSV contract and required JSON metadata. Review [VERIFICATION.md](./VERIFICATION.md) for all four map tasks, combined filters and mobile checks.

## Seeding and reconciliation

The launch historical backfill covers the **12 months from 2025-10-20 through 2026-10-19 inclusive**, before launch on 2026-10-20. This is a fixed launch window, not a rolling window. Historical records meet the same sourcing and editorial standards as current news; age does not relax verification. Search each Tier 1 institution for qualifying events in this window and inventory existing overseas facilities, JVs, management agreements, offices and material operational affiliations. Use the same sourcing standard as a current edition. Keep unverifiable candidates out and list their gaps in coverage notes.

`data/coverage.json` records what was checked, backfill status and unresolved sourcing questions for each institution. The generator reports baseline/backfill totals and per-institution participation in [SEED-REPORT.md](./SEED-REPORT.md). A shared deal counts once overall and once in each participating institution’s profile; per-institution counts therefore need not sum to the global record total.

## Failure and corrections

A failed source, ambiguous MOU, missing date or insufficient major-item evidence is a hold, not permission to infer. Restore generated files from the canonical CSV after fixing the source data. A failed deployment does not establish publication: retain the reviewed commit and retry that deployment after resolving the failure. Label prepared, structurally tested, browser-tested and live-deployed evidence separately.

For an already published correction, retain the Record ID, append a dated correction note to the item and change log, explain the source-supported replacement, regenerate all projections and publish one atomic commit. Exits remain in canonical history and full direct-link evidence, outside the current-only reader.

## Reader release 2026-10-21.1

The canonical Status field now stores lifecycle, including Unknown, independently of `seed_kind`. Never restore Baseline as a lifecycle to preserve an old filter. Old `status=Baseline` URLs resolve to initial-inventory history instead. Do not infer active status from listing, a dated announcement, or an old agreement. Use the explicit `facility_status` sidecar for a planned facility associated with active advisory work.

Research partnerships under the revised methodology must be reviewed against that policy before previously held candidates enter the CSV. The Research focus is available but its systematic coverage remains pending. Do not turn the policy change into invented records or a completed-scan claim.

Reader versions and source inventory dates are separate in `data/release.json`: `reader_version` identifies a software/content presentation release; `as_of` identifies the checked source inventory. A UI or classification release does not advance source dates.

Before publishing UI changes, execute the desktop/mobile journeys in VERIFICATION.md. A passing jsdom integration suite is not browser or visual verification. A release can be saved as a draft PR while the browser gate is outstanding.

## Combined reader taxonomy

Use T10 for research partnerships and T11 for insurer partnerships. An insurer agreement retains supported consulting or patient-access activity as secondary tags. In-Country Representative (T6) follows the official hospital-listing standard in METHODOLOGY.md. Keep Africa and Middle East (non-GCC) separate, including the Caucasus in the latter. Both Middle East labels and legacy Other shared links remain compatible. Profile defaults are map-first; the global mobile explorer defaults to List. Regenerate all projections after canonical CSV changes. Reader integration does not advance inventory or source-verification dates.


## Current reader 2026-10-22.2

Use the shared `isCurrentRecord` Operational predicate across Explore, Institutions, Markets, Compare, tracker, aggregates and developments. Never promote uncertain rows to fill a sparse screen. Remove status/history controls only from primary reader workflows; preserve canonical status, history, corrections, source evidence and direct links. Do not add an inactive archive UI in this release.

An explicit current service directory or Active Projects page can support the precise relationship it offers, after direct source review. Record exact claim, checked date, status rationale, source limitations and append-only corrections. Do not infer activity from an announcement, page existence or lack of an exit. Preserve associated-facility caveats.

For a single sourced multi-market representation, use validated evidence `covered_countries` (including canonical Country, registered spellings, no duplicates) plus `representative_location_note`. Keep one ID; distinguish a documented market served from a physical office. Re-run generation, country filtering, map selection, comparison scope and unique-ID tests. The October 22 per-record [reconciliation](docs/research/reconciliation-2026-10-22.md) is a bounded source review, not a completed monitoring scan.

Keep reader/UI and editorial changes reviewable in separate commits. Update VERIFICATION.md and design-qa.md for the actual candidate; historical screenshots cannot establish a new visual pass. Browser-blocked candidates may be saved only as draft PRs. Do not merge or deploy until the separately authorized publication gate is completed.
