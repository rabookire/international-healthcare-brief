"""Aggregate private editorial decisions across runs, never infer events from URLs."""
import argparse
from collections import Counter, defaultdict
from datetime import date
import json
from pathlib import Path

if __package__:
    from .research_review import private_path
else:
    from research_review import private_path

BASE = {'publisher', 'rotation'}


TRIAL_DATES = frozenset({'2027-01-01', '2027-01-08', '2027-01-15', '2027-01-22'})


def summarize(runs, expected_dates=TRIAL_DATES):
    events = defaultdict(list)
    attempts = Counter()
    gaps = []
    days = set()
    for report, review in runs:
        day = report['as_of']
        date.fromisoformat(day)
        if day in days or review['as_of'] != day:
            raise ValueError('Repeated or mismatched review date')
        days.add(day)
        attempts.update(report['budget']['attempted'])
        if (report['gaps'] or report['audit_gaps'] or report['attempted'] != 450
                or report['sources'] < 341 or review.get('complete') is not True):
            gaps.append(day)
        for event in review['events']:
            if event['kind'] not in ('news', 'backfill', 'statistics', 'held', 'duplicate'):
                raise ValueError('Unknown editorial disposition')
            groups = {report['groups'][q] for url in event['urls']
                      for q in report['unverified'].get(url, [])}
            if event['baseline'] is True:
                groups.add('routine')
            if not event['id'] or not groups or not event['urls'] or type(event['baseline']) is not bool:
                raise ValueError('Missing event attribution')
            events[event['id']].append((day, groups, event['kind']))
    missing = sorted(expected_dates - days)
    unexpected = sorted(days - expected_dates)
    classes = defaultdict(list)
    for key, observations in events.items():
        baseline = [day for day,g,_ in observations if g & (BASE | {'routine'})]
        extra = [day for day,g,_ in observations if g - BASE - {'routine'}]
        kinds = {kind for _,_,kind in observations}
        if 'news' not in kinds:
            category = next(k for k in ('statistics','backfill','duplicate','held') if k in kinds)
        elif not extra or (baseline and min(baseline) < min(extra)):
            category = 'baseline'
        elif baseline:
            category = 'earlier' if min(extra) < min(baseline) else 'both'
        else:
            category = 'unconfirmed' if gaps or missing or unexpected else 'incremental'
        classes[category].append(key)
    return dict(dates=sorted(days), incomplete=gaps, missing_dates=missing,
                unexpected_dates=unexpected, attempts=attempts,
                extra_attempts=sum(n for k,n in attempts.items() if k not in BASE), events=classes)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('directories', nargs='+', type=Path)
    args = parser.parse_args()
    pairs = [(json.loads(private_path(d / 'coverage.json').read_text(encoding='utf-8')),
              json.loads(private_path(d / 'impact.json').read_text(encoding='utf-8'))) for d in args.directories]
    print(json.dumps(summarize(pairs), indent=2))
