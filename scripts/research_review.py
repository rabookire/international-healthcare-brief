#!/usr/bin/env python3
"""Compare an external source list with the reader. No requests, writes to the site or automatic decisions."""
import argparse
import csv
from collections import Counter, defaultdict
from datetime import date
import json
import os
from pathlib import Path
import re
import unicodedata
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
FIELDS = ['Review', 'Candidate ID', 'Related IDs', 'Institution', 'Market', 'Counterparty',
          'Proposed status', 'Current status', 'Source URL', 'Current source', 'Last checked', 'Next step']


def norm(value):
    folded = unicodedata.normalize('NFKD', value.casefold().replace('&', ' and '))
    return ''.join(c for c in folded if c.isalnum())


def link_key(url):
    parsed = urlsplit(url.strip())
    return (parsed.hostname or '').removeprefix('www.'), parsed.path.rstrip('/'), parsed.query


def normalize_market(name):
    return {'uae': 'unitedarabemirates', 'ksa': 'saudiarabia', 'dr': 'dominicanrepublic'}.get(norm(name), norm(name))


def social(url):
    host = (urlsplit(url).hostname or '').lower()
    return any(host == n or host.endswith('.' + n) for n in ('linkedin.com', 'lnkd.in'))


def rows(records, incoming, names):
    """An exact ID can denote a change. Shared names, markets and URLs are leads only."""
    ids, entities, markets, links = {}, defaultdict(set), defaultdict(set), defaultdict(set)
    known = {norm(n) for n in names}
    for r in records:
        key = r['id']
        ids[key] = r
        for name in r['institutions']:
            for place in r.get('covered_countries', [r['country']]):
                pair = (norm(name), normalize_market(place))
                markets[pair].add(key)
                entities[pair + (norm(r['partner']),)].add(key)
                for ref in [r['source_url']] + [s['url'] for s in r.get('sources', [])]:
                    links[pair + link_key(ref)].add(key)
    for item in incoming:
        rid, name, market, partner, status, url = (
            (item.get(k) or '').strip() for k in ('Record ID', 'Institution', 'Country',
                                                  'Partner/Counterparty', 'Status', 'Source URL'))
        pairs = [(norm(n), normalize_market(market)) for n in name.split(';') if n.strip()]
        by_name, by_url = set(), set()
        for pair in pairs:
            by_name.update(entities[pair + (norm(partner),)])
            by_url.update(links[pair + link_key(url)])
        candidates = by_name | by_url
        if rid in ids:
            candidates.add(rid)
        old = ids.get(rid) or (ids[next(iter(candidates))] if len(candidates) == 1 else None)
        parsed = urlsplit(url)
        if social(url):
            # Do not repeat account links or other candidate fields in the report.
            yield ['Social review', '', '', '', '', '', '', '', '', '', '',
                   'Keep personal leads private. Verify organization and attribution before considering an announcement.']
            continue
        if parsed.scheme != 'https' or not parsed.hostname or parsed.username or parsed.password:
            reason, action, url = 'Missing link', 'Obtain a direct public HTTPS source.', ''
        elif not name or not market or not partner or any(n not in known for n, _ in pairs):
            reason, action = 'Entity review', 'Resolve the institution, partner and market before comparing.'
        elif rid in ids and rid not in set().union(*(markets[pair] for pair in pairs)):
            reason, action = 'ID conflict', 'Record ID has a different institution or market. Do not overwrite.'
        elif rid in ids and status and ids[rid]['status'] != status:
            reason, action = 'Status conflict', 'Reopen both sources. Keep prior dates and record the decision on the original ID.'
        elif rid in ids and rid in by_name and rid in by_url:
            reason, action = 'Already linked', 'Check for new facts or dates before editing the existing record.'
        elif rid in ids or candidates:
            reason, action = 'Possible overlap', 'Check partner, scope and milestones. Reuse the original ID when this is the same relationship.'
        else:
            reason, action = 'Check evidence', 'Verify the underlying claim, role, date and scope. An unmatched entry may still duplicate an existing relationship.'
        yield [reason, rid, ', '.join(sorted(candidates)), name, market, partner, status,
               old['status'] if old else '', url, old['source_url'] if old else '',
               old['last_verified'] if old else '', action]


def rechecks(records, channels, as_of, days):
    for r in records:
        if (as_of - date.fromisoformat(r['last_verified'])).days >= days:
            yield ['Recheck relationship', '', r['id'], r['institution'], r['country'], r['partner'], '',
                   r['status'], '', r['source_url'], r['last_verified'], 'Check for a change or exit. A review date is not an event.']
    for s in channels:
        if (as_of - date.fromisoformat(s['checked'])).days >= days:
            yield ['Recheck source', '', s['id'], s['institution'], s['market'], s['publisher'], '',
                   s['kind'], '', s['url'], s['checked'], 'Revisit linked figures, payer rules and service availability.']


def cell(value):
    return "'" + value if value.lstrip().startswith(('=', '+', '-', '@')) else value


def private_path(path):
    dest = path.expanduser().resolve()
    if dest == ROOT or ROOT in dest.parents:
        raise ValueError('Use a private path outside the repository.')
    return dest


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--compare', type=Path, help='External CSV with the tracker headers or the six fields in RUNBOOK.md')
    parser.add_argument('--recheck-days', type=int, help='Include sources and records last checked at least this many days ago')
    parser.add_argument('--as-of', type=date.fromisoformat, default=date.today())
    parser.add_argument('--output', required=True, type=Path, help='New private CSV outside this repository')
    args = parser.parse_args()
    if args.recheck_days is None and not args.compare:
        parser.error('Choose --compare and/or --recheck-days.')
    if args.recheck_days is not None and args.recheck_days < 0:
        parser.error('Days must be nonnegative.')
    def data(name):
        return json.loads((ROOT / 'data' / (name + '.json')).read_text(encoding='utf-8'))
    records = data('tracker')['records']
    names = [m['name'] for m in data('member-directory')['members']]
    report = []
    if args.compare:
        with private_path(args.compare).open(encoding='utf-8-sig', newline='') as source:
            reader = csv.DictReader(source)
            if not {'Institution', 'Country', 'Partner/Counterparty', 'Source URL'} <= set(reader.fieldnames or []):
                parser.error('Missing Institution, Country, Partner/Counterparty or Source URL column.')
            report.extend(rows(records, reader, names))
    if args.recheck_days is not None:
        report.extend(rechecks(records, data('market-research')['channels'], args.as_of, args.recheck_days))
    dest = private_path(args.output)
    with os.fdopen(os.open(dest, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), 'w', encoding='utf-8-sig', newline='') as out:
        writer = csv.writer(out)
        writer.writerow(FIELDS)
        writer.writerows([cell(v) for v in entry] for entry in report)
    print(json.dumps(dict(Counter(r[0] for r in report)), sort_keys=True))


if __name__ == '__main__':
    try:
        main()
    except (ValueError, OSError, csv.Error) as exc:
        raise SystemExit(f'Cannot create review queue: {exc}')
