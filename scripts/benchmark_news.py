"""Known-citation diagnostic. Never infer feed completeness from these probes."""
import argparse
from datetime import date, timedelta
import json
from pathlib import Path
from urllib.parse import urlsplit, unquote

if __package__:
    from . import discovery_plan, newsrooms, weekly_search
else:
    import discovery_plan, newsrooms, weekly_search


def window(value, end):
    if len(value) == 4:
        return date(int(value), 1, 1) - timedelta(days=1), min(end, date(int(value), 12, 31))
    if len(value) == 7:
        start = date.fromisoformat(value + '-01')
        stop = (start + timedelta(days=32)).replace(day=1)
        return start - timedelta(days=1), min(end, stop - timedelta(days=1))
    day = date.fromisoformat(value)
    friday = min(end, day + timedelta(days=(4 - day.weekday()) % 7))
    return friday - timedelta(days=10), friday


def routes(story, targets, end):
    start, stop = window(story['date'], end)
    queries = {newsrooms.queries(t, stop, (stop - start).days) for t in targets
               if weekly_search.on_site(story['source'], urlsplit(t['url']).hostname.removeprefix('www.'))}
    suffix = ' after:2023-12-31 before:' + str(end + timedelta(days=1))
    return sorted(queries), discovery_plan.topic(story) + suffix, discovery_plan.topic(story, True) + suffix


def replay(rows, end):
    """Use only pairs known before each dated story. Never seed future coverage from the answer."""
    first = {}
    for row in rows:
        if len(row['date']) != 10:
            continue
        for label in (False, True):
            t = discovery_plan.topic(row, label)
            first[t] = min(row['date'], first.get(t, row['date']))
    jobs = {}
    for row in rows:
        if len(row['date']) != 10:
            continue
        day = date.fromisoformat(row['date'])
        friday = day + timedelta(days=(4 - day.weekday()) % 7)
        queries = []
        for i in range(5):
            review = friday + timedelta(days=7*i)
            if review > end or (review - day).days >= 35:
                break
            for q in discovery_plan.watch([row], review, 10):
                if first[q.split(' after:')[0]] < row['date']:
                    queries.append(q)
        jobs[row['key']] = queries
    return jobs


def key(url):
    u = urlsplit(url)
    return (u.hostname.removeprefix('www.'), unquote(u.path).rstrip('/'), u.query)


def score(rows, plans, receipts, snapshot):
    expected = {q for queries, pair, org in plans for q in queries + [pair, org]}
    answers = {}
    for r in receipts:
        q = r['q']
        if q not in expected or q in answers or r['status'] not in ('results', 'empty'):
            raise ValueError('Unexpected, duplicate or failed search. Resolve before scoring.')
        if bool(r['links']) != (r['status'] == 'results'):
            raise ValueError('Result status disagrees with links.')
        answers[q] = {key(u) for u in r['links']}
    if set(answers) != expected:
        raise ValueError('Incomplete benchmark receipts')
    pages = {key(u) for u in snapshot}
    markets = set().union(*(answers[p] for _, p, _ in plans))
    partners = set().union(*(answers[o] for _, _, o in plans))
    for story, (sites, pair, org) in zip(rows, plans):
        url = key(story['source'])
        yield {**story, 'registered': bool(sites), 'publisher': any(url in answers[q] for q in sites),
               'counterparty': url in partners, 'geography': url in markets, 'listing': url in pages}


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--as-of', type=date.fromisoformat, required=True)
    p.add_argument('--receipts', type=Path)
    p.add_argument('--snapshot', type=Path)
    p.add_argument('--replay', action='store_true', help='Include a prior-relationship-only replay')
    args = p.parse_args()
    rows = [s for s in discovery_plan.stories() if s['date'] <= args.as_of.isoformat()]
    targets = newsrooms.registry()
    plans = [routes(s, targets, args.as_of) for s in rows]
    extra = replay(rows, args.as_of) if args.replay else {}
    required = {q for queries in extra.values() for q in queries}
    if not args.receipts:
        print(json.dumps(sorted(required | {q for sites, pair, org in plans for q in sites + [pair, org]}), ensure_ascii=False))
        return
    with weekly_search.private_path(args.receipts).open(encoding='utf-8') as f:
        receipts = [json.loads(line) for line in f]
    snapshot = {}
    if args.snapshot:
        doc = json.loads(weekly_search.private_path(args.snapshot).read_text(encoding='utf-8'))
        if doc['as_of'] != args.as_of.isoformat():
            p.error('Snapshot date does not match')
        snapshot = doc['changes']
    recurring = {}
    for r in receipts:
        q = r['q']
        if q not in required:
            continue
        if (q in recurring or r['status'] not in ('results', 'empty')
                or bool(r['links']) != (r['status'] == 'results')):
            p.error('Invalid or duplicate prior relationship probe.')
        recurring[q] = {key(u) for u in r['links']}
    if set(recurring) != required:
        p.error('Missing prior relationship probes.')
    base = [r for r in receipts if r['q'] not in required]
    scored = list(score(rows, plans, base, snapshot))
    if args.replay:
        for r in scored:
            probes = extra.get(r['key'], [])
            r['scheduled'] = bool(probes)
            r['rotation'] = any(key(r['source']) in recurring[q] for q in probes)
    print(json.dumps(scored, ensure_ascii=False))


if __name__ == '__main__':
    main()
