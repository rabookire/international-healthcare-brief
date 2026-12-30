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
    from . import newsrooms
    from .research_review import private_path, cell
else:
    import newsrooms
    from research_review import private_path, cell


def on_site(url, host):
    if not isinstance(url, str) or any(c.isspace() for c in url):
        return False
    u = urlsplit(url)
    name = u.hostname or ''
    return (u.scheme == 'https' and u.username is None and u.port in (None, 443)
            and (name == host or name.endswith('.' + host)))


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


def reconcile(sources, receipts, previous=()):
    queries = dict.fromkeys(s['query'] for s in sources if s['query'])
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
    return dict(sources=len(ledger), routes=Counter(s['reason'] for s in ledger),
                outcomes=counts, searches=len(queries), attempted=len(results),
                gaps=sum(counts[k] for k in ('pending', 'error', 'off-site')),
                pending=pending, unverified=leads, ledger=ledger,
                seen_before=[url for url in leads if url in seen])


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('worklist', type=Path)
    p.add_argument('--as-of', required=True, type=date.fromisoformat)
    p.add_argument('--lookback', type=int, default=10)
    p.add_argument('--receipts', type=Path, help='Private JSON lines from this week’s searches')
    p.add_argument('--record', type=json.loads, help='Append one batch of search receipts to --receipts')
    p.add_argument('--previous', type=Path, help='Flag returning URLs from a previous private report')
    p.add_argument('--report', type=Path, help='New private JSON report, exit 1 on search gaps')
    args = p.parse_args()
    if not 10 <= args.lookback <= 366:
        p.error('Use a 10–366 day weekly window.')
    with private_path(args.worklist).open(encoding='utf-8-sig', newline='') as f:
        sources = plan(newsrooms.registry(), csv.DictReader(f), args.as_of, args.lookback)
    receipts = []
    dest = private_path(args.receipts) if args.receipts else None
    if dest and (dest.exists() or args.record is None):
        with dest.open(encoding='utf-8') as f:
            receipts = [json.loads(line) for line in f]
    if args.record is not None:
        if not dest or args.report or not isinstance(args.record, list) or not 1 <= len(args.record) <= 4:
            p.error('Use --record with --receipts alone and a batch of one to four results.')
        reconcile(sources, receipts + args.record)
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
    result = reconcile(sources, receipts, previous)
    result.update(as_of=args.as_of.isoformat(), lookback=args.lookback)
    if not args.report:
        print(json.dumps(result['pending'], ensure_ascii=False))
        return
    dest = private_path(args.report)
    with os.fdopen(os.open(dest, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), 'w', encoding='utf-8') as f:
        json.dump(result, f, ensure_ascii=False, indent=2)
    print(json.dumps({k: v for k, v in result.items() if k not in ('pending', 'unverified', 'ledger', 'seen_before')}))
    if result['gaps']:
        raise SystemExit(1)


if __name__ == '__main__':
    try:
        main()
    except (ValueError, KeyError, TypeError, OSError, csv.Error) as exc:
        raise SystemExit(f'Cannot reconcile weekly coverage: {exc}')
