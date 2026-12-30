"""Reconcile private weekly newsroom checks with the editorial agent's searches."""
import argparse
from collections import Counter
import csv
from datetime import date
import json
import os
from pathlib import Path
import re
from urllib.parse import parse_qs, urlsplit

if __package__:
    from . import newsrooms, discovery_plan, search_budget
    from .research_review import private_path, cell
else:
    import newsrooms, discovery_plan, search_budget
    from research_review import private_path, cell


# Keep the historical benchmark defaults reproducible. The live plan uses only
# the existing five flexible slots, with private leads taking precedence.
NEWS_LEADS = [
    '("international patients" OR "international services") hospital (exhibitor OR booth OR stand)',
    '("medical travel" OR "international healthcare") hospital (sponsor OR sponsorship)',
    '("international patient" OR "global patient services") hospital (speaker OR keynote OR panelist)',
    '("international patient services" OR "global services" OR "international advisory") hospital (appoints OR names OR director)',
    'hospital ("international representative" OR "in-country representative" OR "representative office") (joins OR appointed OR expands)',
]


def friday_plan(sources, rows, end, days, leads):
    return search_budget.allocate(sources, rows, end, days, leads, defaults=NEWS_LEADS)


def on_site(url, host):
    if not isinstance(url, str) or any(c.isspace() for c in url):
        return False
    try:
        u = urlsplit(url)
        name = u.hostname or ''
        return bool(name and u.scheme == 'https' and u.username is None and u.port in (None, 443)
                    and (host is None or name == host or name.endswith('.' + host)))
    except ValueError:
        return False


def plan(targets, rows, end, days):
    expected = {(t['role'], t['market'], cell(t['publisher']), t['url']): t for t in targets}
    if len(expected) != len(targets) or not expected:
        raise ValueError('Empty or duplicate registry')
    sources = []
    for row in rows:
        kind = row['Type']
        if not kind.endswith(' discovery') or kind == 'Outcomes discovery':
            continue
        key = (kind.removesuffix(' discovery'), row['Market'], row['Publisher'], row['URL'])
        if key not in expected or row['Cadence'] != 'weekly':
            raise ValueError(f'Duplicate or unexpected source {key}')
        target = expected.pop(key)
        query = newsrooms.queries(target, end, days)
        host, window = query.split()[0][5:], query[query.rindex(' after:'):]
        saved = parse_qs(urlsplit(row['Review task']).query).get('q', [''])[0]
        if not saved.startswith('site:' + host + ' ') or not saved.endswith(window):
            raise ValueError('Different publisher or search window. Start a fresh weekly scan.')
        state = row['Source']
        count = re.match(r'^(\d+) matching links\b', state)
        if count:
            n = int(count[1])
            reason = 'empty' if not n else 'capped' if n > newsrooms.LIMIT else 'unconfirmed'
        elif state.startswith('Check manually'):
            reason = 'inaccessible'
        elif state == 'Manual search':
            reason = 'unscanned'
        else:
            raise ValueError(f'Unknown scan outcome {state}')
        # A keyword match alone may be navigation or years old.
        if (reason == 'unconfirmed' and row['Outcome'] == 'archive checked'
                and row['Checked on'] == end.isoformat() and on_site(row['Evidence link'], host)):
            reason, query = 'direct', None
        sources.append({**target, 'reason': reason, 'query': query})
    if expected:
        raise ValueError(f'{len(expected)} registry entries missing')
    return sources


def reconcile(sources, receipts, previous=(), watch=(), changes=(), reviewed=()):
    queries = dict.fromkeys(s['query'] for s in sources if s['query'])
    queries.update(dict.fromkeys(watch))
    results, attempts, leads = {}, Counter(), {}
    for receipt in receipts:
        query, outcome, links = receipt['q'], receipt['status'], receipt['links']
        if query not in queries or results.get(query, 'error') != 'error' or attempts[query] >= 2:
            raise ValueError('Stale, unknown or repeated search receipt')
        if (outcome not in ('results', 'empty', 'error') or not isinstance(links, list)
                or bool(links) != (outcome == 'results')):
            raise ValueError('Inconsistent search result')
        attempts[query] += 1
        host = query.split()[0][5:]
        if query in watch and not query.startswith('site:'):
            usable = [u for u in links if on_site(u, None)]
        else:
            usable = [url for url in links if on_site(url, host)]
        if links and not usable:
            outcome = 'off-site'
        for url in dict.fromkeys(usable):
            leads.setdefault(url, []).append(query)
        results[query] = outcome
    pending = [q for q in queries if q not in results or (results[q] == 'error' and attempts[q] < 2)]
    seen = set(previous)
    ledger = [{**s, 'outcome': results.get(s['query'], 'pending') if s['query'] else 'direct'}
              for s in sources]
    counts = Counter(s['outcome'] for s in ledger)
    audits = {q: results.get(q, 'pending') for q in watch}
    audit_gaps = sum(value not in ('results', 'empty') for value in audits.values())
    priority = [url for url in leads if url not in seen or url in changes]
    settled = set(reviewed) & seen
    carry = [url for url in leads if url in seen and url not in changes and url not in settled]
    return dict(sources=len(ledger), routes=Counter(s['reason'] for s in ledger),
                outcomes=counts, searches=len(queries), attempted=len(results),
                gaps=sum(counts[k] for k in ('pending', 'error', 'off-site')),
                publisher_queries=len(queries)-len(audits), market_queries=len(audits),
                audit_gaps=audit_gaps, market_audit=audits, priority=priority,
                priority_count=len(priority), unique_links=len(leads),
                carry=carry, unresolved_repeats=len(carry),
                pending=pending, unverified=leads, ledger=ledger,
                seen_before=[url for url in leads if url in seen])


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('worklist', type=Path)
    p.add_argument('--as-of', required=True, type=date.fromisoformat)
    p.add_argument('--lookback', type=int, default=10)
    p.add_argument('--receipts', type=Path, help='Private JSON lines from this week’s searches')
    p.add_argument('--record', type=json.loads, help='Append one batch of search receipts to --receipts')
    p.add_argument('--leads', type=Path, help='Private JSON array of up to five public lead searches')
    p.add_argument('--audit', choices=('rotation', 'full', '450'), help='Add the market rotation or catch up every pair')
    p.add_argument('--snapshot', type=Path, help='Flag changed links from this scan when writing a report')
    p.add_argument('--reviewed', type=Path, help='Prior private decisions file for unchanged repeats')
    p.add_argument('--previous', type=Path, help='Flag returning URLs from a previous private report')
    p.add_argument('--report', type=Path, help='New private JSON report, exit 1 on search gaps')
    args = p.parse_args()
    if not 10 <= args.lookback <= 366:
        p.error('Use a 10–366 day weekly window.')
    with private_path(args.worklist).open(encoding='utf-8-sig', newline='') as f:
        sources = plan(newsrooms.registry(), csv.DictReader(f), args.as_of, args.lookback)
    audit = discovery_plan.watch(discovery_plan.stories(), args.as_of, args.lookback,
                                 args.audit == 'full') if args.audit in ('rotation','full') else []
    if args.leads and args.audit != '450':
        p.error('--leads requires --audit 450')
    if args.audit == '450':
        leads = json.loads(private_path(args.leads).read_text(encoding='utf-8')) if args.leads else []
        # Keep the publisher control fixed even when an archive was manually checked.
        for source in sources:
            if not source['query']:
                source['query'] = newsrooms.queries(source, args.as_of, args.lookback)
        groups = friday_plan(sources, discovery_plan.stories(), args.as_of, args.lookback, leads)
        audit = [q for q in groups if groups[q] != 'publisher']
    receipts = []
    dest = private_path(args.receipts) if args.receipts else None
    if dest and (dest.exists() or args.record is None):
        with dest.open(encoding='utf-8') as f:
            receipts = [json.loads(line) for line in f]
    if args.record is not None:
        if not dest or args.report or not isinstance(args.record, list) or not 1 <= len(args.record) <= 4:
            p.error('Use --record with --receipts alone and a batch of one to four results.')
        reconcile(sources, receipts + args.record, watch=audit)
        with os.fdopen(os.open(dest, os.O_WRONLY | os.O_CREAT | os.O_APPEND, 0o600), 'a', encoding='utf-8') as f:
            f.write(''.join(json.dumps(r) + '\n' for r in args.record))
        return
    previous = {}
    if args.previous:
        with private_path(args.previous).open(encoding='utf-8') as f:
            prior = json.load(f)
        if not args.report or date.fromisoformat(prior['as_of']) >= args.as_of:
            p.error('Use --previous with an earlier report and a new --report.')
        previous = prior['unverified']
    changes = {}
    if args.snapshot:
        with private_path(args.snapshot).open(encoding='utf-8') as f:
            snapshot = json.load(f)
        if not args.report or snapshot['as_of'] != args.as_of.isoformat():
            p.error('Use the matching scan snapshot with --report.')
        changes = snapshot['changes']
    reviewed = []
    if args.reviewed:
        if not args.previous:
            p.error('Use --reviewed with --previous.')
        decisions = json.loads(private_path(args.reviewed).read_text(encoding='utf-8'))
        if decisions['as_of'] != prior['as_of']:
            p.error('Prior decisions do not match the previous report.')
        reviewed = [url for url, decision in decisions['outcomes'].items()
                    if decision in ('verified', 'excluded', 'duplicate')]
    result = reconcile(sources, receipts, previous, audit, changes, reviewed)
    result.update(as_of=args.as_of.isoformat(), lookback=args.lookback)
    if not args.report:
        print(json.dumps(result['pending'], ensure_ascii=False))
        return
    if args.audit == '450':
        search_budget.annotate(result, groups, receipts)
    dest = private_path(args.report)
    with os.fdopen(os.open(dest, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), 'w', encoding='utf-8') as f:
        json.dump(result, f, ensure_ascii=False, indent=2)
    detail = {'pending', 'unverified', 'ledger', 'seen_before', 'priority', 'market_audit', 'carry',
              'groups', 'extra_only_urls', 'compare_links'}
    print(json.dumps({k: v for k, v in result.items() if k not in detail}))
    if result['gaps'] or result['audit_gaps']:
        raise SystemExit(1)


if __name__ == '__main__':
    try:
        main()
    except (ValueError, KeyError, TypeError, OSError, csv.Error) as exc:
        raise SystemExit(f'Cannot reconcile weekly coverage: {exc}')
