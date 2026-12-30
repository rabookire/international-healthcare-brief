"""Compare the two arms of a single 450-search historical retrieval test."""
import argparse
from collections import Counter
from datetime import date, timedelta
import json
from pathlib import Path

if __package__:
    from . import benchmark_news, discovery_plan, newsrooms, search_budget, weekly_search
else:
    import benchmark_news, discovery_plan, newsrooms, search_budget, weekly_search


def archive_plan(rows, end):
    sources = [{'query': newsrooms.queries(t, end, 10)} for t in newsrooms.registry()]
    groups = search_budget.allocate(sources, rows, end)
    window = ' after:2023-12-31 before:' + str(end + timedelta(days=1))
    queries = {q.split(' after:')[0] + window: g for q, g in groups.items()}
    if len(queries) != 450:
        raise ValueError('Duplicate historical queries')
    return queries


def score(rows, groups, responses):
    docs = {}
    seen = set()
    for r in responses:
        q = r['q']
        if (q in seen or q not in groups or r['status'] not in ('results','empty')
                or bool(r['links']) != (r['status'] == 'results')):
            raise ValueError('Resolve invalid, missing or repeated results before scoring')
        seen.add(q)
        host = q.split()[0][5:] if q.startswith('site:') else None
        for url in r['links']:
            if weekly_search.on_site(url, host):
                docs.setdefault(benchmark_news.key(url), set()).add(groups[q])
    if seen != set(groups):
        raise ValueError('Incomplete archive search')
    for row in rows:
        matches = docs.get(benchmark_news.key(row['source']), set())
        arm = 'baseline' if matches & {'publisher','rotation'} else 'added' if matches else 'missed'
        yield dict(key=row['key'], date=row['date'], arm=arm, groups=sorted(matches))


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--as-of', required=True, type=date.fromisoformat)
    p.add_argument('--results', type=Path, help='Private JSON array of completed search responses')
    args = p.parse_args()
    stories = [r for r in discovery_plan.stories() if r['date'] <= args.as_of.isoformat()]
    plan = archive_plan(stories, args.as_of)
    if not args.results:
        print(json.dumps(list(plan), ensure_ascii=False))
    else:
        raw = json.loads(weekly_search.private_path(args.results).read_text(encoding='utf-8'))
        scored = list(score(stories, plan, raw))
        print(json.dumps(dict(counts=Counter(r['arm'] for r in scored), stories=scored)))
