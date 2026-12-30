# International Healthcare Brief

Public-source intelligence for U.S. hospital international-program leaders: discover who is active in a market, understand the documented relationship, and compare two or three institutions.

[Live main release](https://rabookire.github.io/international-healthcare-brief/) · [Methodology](METHODOLOGY.md) · [Verification](VERIFICATION.md)

## Reader

Filter the map by market, institution and activity. Open Market to browse all markets. Compare uses the same operational records as the map. Latest shows dated developments, including signed agreements and documented work. A source link opens the supporting evidence. The detailed record list lives under Sources.

[Weekly research review](RUNBOOK.md#weekly-research-review) describes the source worklist, verification, changes to existing relationships and review of a single draft PR. The weekly worklist includes newsroom and outbound statistics searches. The Friday review checks every registered source, runs targeted fallback searches through the research agent and reconciles missing results. Read the [176-story benchmark and missed citations](docs/research/news-replay.md). The repository itself schedules no collection. The [release metadata](data/release.json) identifies the checked inventory. Individual claims retain their own dates.

## Build and verify

Production is static HTML/CSS and native JavaScript modules. It has no backend, account, tracking or production npm dependency. The CSV and evidence sidecars feed deterministic Python projections. Node dependencies are development-only.

```bash
npm ci --ignore-scripts
python3 scripts/dev_server.py
```

Use the HTTP address printed by the server. After changing canonical inputs, regenerate and check:

```bash
python3 scripts/generate.py
python3 scripts/generate.py --check
python3 -m unittest discover -s tests -v
npm test
npm run format:check
python3 scripts/package_site.py
```

`assets/entry.mjs` starts the reader. `assets/desk.mjs` handles navigation, `assets/intelligence.mjs` builds the shared model and `assets/workspace.mjs` and `assets/briefing.mjs` render the views. The previous reader remains available via `?reader=classic`.

Read [the editorial runbook](RUNBOOK.md) and [data contract](scripts/README.md) before editing facts. An institution’s source profile says nothing about its level of activity. A served market may have remote support. A signed agreement alone cannot establish delivery. An active advisory mandate may concern a planned facility.

GitHub Actions validates pull requests. Publication runs only from main or an explicitly triggered main workflow. Confirm the exact deployed commit and returned Pages URL before reporting a release live.
