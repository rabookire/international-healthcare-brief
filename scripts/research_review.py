#!/usr/bin/env python3
"""Build a private source worklist or compare leads. Optional public link discovery. No publishing or scheduling."""
import argparse
import csv
from collections import Counter, defaultdict
from datetime import date, timedelta
import json
import os
from pathlib import Path
import re
import unicodedata
from urllib.parse import urlsplit

if __package__:
    from . import newsrooms, listing_changes
else:
    import newsrooms, listing_changes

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
    return {'uae': 'unitedarabemirates', 'ksa': 'saudiarabia', 'dr': 'dominicanrepublic',
            'thebahamas': 'bahamas'}.get(norm(name), norm(name))


def social(url):
    host = (urlsplit(url).hostname or '').lower()
    return any(host == n or host.endswith('.' + n) for n in ('linkedin.com', 'lnkd.in'))


def rows(records, incoming, names, histories=(), access=()):
    """An exact ID can denote a change. Shared names, markets and URLs are leads only."""
    ids, entities, markets, links = {}, defaultdict(set), defaultdict(set), defaultdict(set)
    known = {norm(n) for n in names}
    additional = defaultdict(set)
    for a in access:
        additional[a['related']].update(a.get('urls', []))
    for r in records:
        key = r['id']
        ids[key] = r
        for name in r['institutions']:
            for place in r.get('covered_countries', [r['country']]):
                pair = (norm(name), normalize_market(place))
                markets[pair].add(key)
                entities[pair + (norm(r['partner']),)].add(key)
                refs = {r['source_url'], *additional[key]}
                refs.update(s['url'] for s in r.get('sources', []))
                refs.update(e['source_url'] for e in r.get('events', []))
                for ref in refs:
                    links[pair + link_key(ref)].add(key)
    # Historical work can be documented before a current operating role exists.
    # A hit here is a review prompt, never evidence for a tracker status.
    history_by_name, history_by_url = defaultdict(set), defaultdict(set)
    for h in histories:
        for name in h['institutions']:
            for place in h.get('markets') or [h['market']]:
                pair = norm(name), normalize_market(place)
                history_by_name[pair + (norm(h['partner']),)].add(h['id'])
                for ev in h['events']:
                    history_by_url[pair + link_key(ev['source'])].add(h['id'])
    for item in incoming:
        rid, name, market, partner, status, url = (
            (item.get(k) or '').strip() for k in ('Record ID', 'Institution', 'Country',
                                                  'Partner/Counterparty', 'Status', 'Source URL'))
        pairs = [(norm(n), normalize_market(market)) for n in name.split(';') if n.strip()]
        by_name, by_url, history = set(), set(), set()
        for pair in pairs:
            by_name.update(entities[pair + (norm(partner),)])
            by_url.update(links[pair + link_key(url)])
            history.update(history_by_name[pair + (norm(partner),)])
            history.update(history_by_url[pair + link_key(url)])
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
        elif history:
            reason, action = 'History overlap', 'Check the existing timeline and linked record before adding a milestone. A report alone cannot establish ongoing operations.'
        elif rid in ids or candidates:
            reason, action = 'Possible overlap', 'Check partner, scope and milestones. Reuse the original ID when this is the same relationship.'
        else:
            reason, action = 'Check evidence', 'Verify the underlying claim, role, date and scope. An unmatched entry may still duplicate an existing relationship.'
        yield [reason, rid, ', '.join(sorted(candidates | history)), name, market, partner, status,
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


# Ordered by the type of review, not by how recently a URL was checked.
# An annual report remains in the monthly worklist even when there is no new edition.
CADENCES = {
    'daily': {'Newsroom', 'Conference'},
    'weekly': {'International program', 'Hospital', 'Payer', 'Referral rules', 'Regulator',
               'Research', 'Contracts'},
    'monthly': {'Official statistics', 'Financial report', 'Airport schedule', 'Airline schedule'},
}
TASKS = {
    'daily': 'Look for new releases from both parties. Check the status and original event date.',
    'weekly': 'Check current service, location, eligibility and decision authority against the prior source.',
    'monthly': 'Check for revised figures, definitions, coverage, changes in access and implications for the brief.',
}
PLAN_FIELDS = ['Cadence', 'Institution', 'Market', 'Publisher', 'Type', 'Source', 'URL',
               'Source IDs', 'Related IDs', 'Oldest check', 'Review task', 'Outcome', 'Checked on', 'Evidence link']


def worklist(channels, records, histories, primary, cadence):
    """One document per review. Preserve every source ID, including distinct PDF pages."""
    linked = defaultdict(set)
    for r in records:
        refs = {r['source_url'], *(s['url'] for s in r.get('sources', []))}
        refs.update(ev['source_url'] for ev in r.get('events', []))
        for url in refs:
            linked[link_key(url)].add(r['id'])
    for h in histories:
        for event in h['events']:
            linked[link_key(event['source'])].add(h['id'])
    groups = defaultdict(list)
    for source in channels:
        if social(source['url']):
            # LinkedIn is reviewed manually, without extracting posts, profiles or credentials.
            continue
        lane = next((k for k, kinds in CADENCES.items() if source['kind'] in kinds), None)
        if lane is None:
            raise ValueError('Unclassified source type: ' + source['kind'])
        if cadence in ('all', lane):
            groups[lane, link_key(source['url'])].append(source)

    def join(group, field):
        return ' | '.join(dict.fromkeys(item[field] for item in group if item[field]))

    def priority(key):
        lane, url = key
        items = groups[key]
        return (list(CADENCES).index(lane), not any(i['institution'] in primary for i in items),
                join(items, 'institution') or join(items, 'publisher'), min(i['checked'] for i in items),
                join(items, 'title'), str(url))

    if cadence in ('all', 'daily'):
        yield ['daily', '', 'Global', 'USCIPP and hospital organizations', 'Manual review',
               'Public organization announcements', '', '', '', '',
               'Open public posts individually. Look for an official release. Keep personal leads private.',
               '', '', '']
    for lane, key in sorted(groups, key=priority):
        group = groups[lane, key]
        yield [lane, join(group, 'institution'), join(group, 'market'), join(group, 'publisher'),
               join(group, 'kind'), join(group, 'title'), group[0]['url'], join(group, 'id'),
               ' | '.join(sorted(linked[key])), min(i['checked'] for i in group), TASKS[lane], '', '', '']


def friday_news(data, day, lookback):
    """Direct checks catch edits to undated lists outside the search window."""
    review = ('Find the current and next edition. Verify exhibitor stands, sponsors and speaker agendas '
              'against dated organizer sources. Never infer attendance or reuse a prior roster.')
    for name, url in [
        ('Global Health Exhibition Riyadh', 'https://www.globalhealthsaudi.com/'),
        ('Abu Dhabi Future Health Summit', 'https://futurehealthinitiative.ae/'),
        ('WHX Dubai', 'https://www.worldhealthexpo.com/events/healthcare/dubai/'),
        ('ITIC', 'https://www.itic.co/'),
        ('USCIPP / NCHL events', 'https://www.nchl.org/'),
    ]:
        yield ['weekly', '', 'Global', name, 'News calendar', name, url, '', '', '', review, '', '', '']

    channels = {c['id']: c for c in data['channels']}
    grouped = defaultdict(list)
    for event in data['newsEvents']:
        end = date.fromisoformat(event['end'])
        if end < day - timedelta(days=max(30, lookback)):
            continue
        task = ('Check dates, changes, cancellations, booth numbers, sponsors and scheduled speakers.'
                if end >= day else 'Check the organizer or hospital recap for documented participation.')
        refs = [event['source'], event['dates']]
        for role in event['roles']:
            refs.extend(role.get('citations', [role.get('citation', event['source'])]))
        for ref in dict.fromkeys(refs):
            channel = channels[ref]
            grouped[link_key(channel['url'])].append((channel, event, task))
    for items in grouped.values():
        source = items[0][0]
        yield ['weekly', '', source['market'], source['publisher'], 'News edition',
               ' | '.join(dict.fromkeys(e['title'] + ' ' + e['start'] for _, e, _ in items)),
               source['url'], ' | '.join(dict.fromkeys(c['id'] for c, _, _ in items)),
               ' | '.join(dict.fromkeys(e['id'] for _, e, _ in items)),
               min(c['checked'] for c, _, _ in items),
               ' '.join(dict.fromkeys(t for _, _, t in items)), '', '', '']


def cell(value):
    return "'" + value if value.lstrip().startswith(('=', '+', '-', '@')) else value


def private_path(path):
    dest = path.expanduser().resolve()
    if dest == ROOT or ROOT in dest.parents:
        raise ValueError('Use a private path outside the repository.')
    return dest


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--cadence', choices=[*CADENCES, 'all'], help='List sources for manual review by cadence')
    parser.add_argument('--compare', type=Path, help='External CSV with the tracker headers or the six fields in RUNBOOK.md')
    parser.add_argument('--recheck-days', type=int, help='Include sources and records last checked at least this many days ago')
    parser.add_argument('--as-of', type=date.fromisoformat, default=date.today())
    parser.add_argument('--scan-newsrooms', action='store_true',
                        help='Also inspect public landing pages for candidate links (weekly or all only)')
    parser.add_argument('--snapshot', type=Path, help='New private listing snapshot for the weekly scan')
    parser.add_argument('--prior-snapshot', type=Path, help='Compare with an earlier private snapshot')
    parser.add_argument('--lookback', type=int, default=10, help='Calendar days in publisher search links')
    parser.add_argument('--output', required=True, type=Path, help='New private CSV outside this repository')
    args = parser.parse_args()
    if (args.snapshot and not args.scan_newsrooms) or (args.prior_snapshot and not args.snapshot):
        parser.error('Snapshot comparison requires --scan-newsrooms and --snapshot')
    if args.snapshot and (private_path(args.snapshot).exists() or private_path(args.snapshot) == private_path(args.output)):
        parser.error('Use a new, separate snapshot file')
    if args.scan_newsrooms and args.cadence not in ('weekly', 'all'):
        parser.error('--scan-newsrooms requires --cadence weekly or all')
    if not 1 <= args.lookback <= 366:
        parser.error('Lookback must be 1–366 days.')
    dest = private_path(args.output)
    if dest.exists():
        parser.error('Use a new private filename.')
    if args.cadence and (args.compare or args.recheck_days is not None):
        parser.error('Use a separate file for the source worklist.')
    if not args.cadence and args.recheck_days is None and not args.compare:
        parser.error('Choose --cadence, --compare or --recheck-days.')
    if args.recheck_days is not None and args.recheck_days < 0:
        parser.error('Days must be nonnegative.')
    def data(name):
        return json.loads((ROOT / 'data' / (name + '.json')).read_text(encoding='utf-8'))
    records = data('tracker')['records']
    names = [m['name'] for m in data('member-directory')['members']]
    report = []
    if args.cadence:
        report.extend(worklist(data('market-research')['channels'], records, data('relationships'),
                               set(data('institutions')), args.cadence))
    if args.cadence in ('weekly', 'all'):
        targets = newsrooms.registry()
        listings = {} if args.snapshot else None
        results = newsrooms.scan(targets, listings) if args.scan_newsrooms else None
        if args.snapshot:
            prior = private_path(args.prior_snapshot) if args.prior_snapshot else None
            listing_changes.save(private_path(args.snapshot), listings, prior, args.as_of, newsrooms.MATCH, targets)
        research = data('market-research')
        channels = research['channels']
        existing = {link_key(row[6]): row for row in report if row[6]}
        for row in friday_news(research, args.as_of, args.lookback):
            prior = existing.get(link_key(row[6]))
            if prior:
                prior[10] += ' ' + row[10]
            else:
                report.append(row)
        for row in report:
            if row[4] == 'International program' or 'global-uscipp' in row[7].split(' | '):
                row[10] += (' Check international leadership and representative changes against dated '
                            'institutional announcements. A team directory alone cannot date a hire.')
        known = {c['url'] for c in channels}
        known.update(e['source'] for h in data('relationships') for e in h['events'])
        known.update(e['source_url'] for r in records for e in r['events'])
        report.extend(newsrooms.discovery(targets, args.as_of, args.lookback, results, known))
        report.extend(newsrooms.discovery(newsrooms.outcome_targets(channels), args.as_of, args.lookback))
    if args.compare:
        with private_path(args.compare).open(encoding='utf-8-sig', newline='') as source:
            reader = csv.DictReader(source)
            if not {'Institution', 'Country', 'Partner/Counterparty', 'Source URL'} <= set(reader.fieldnames or []):
                parser.error('Missing Institution, Country, Partner/Counterparty or Source URL column.')
            report.extend(rows(records, reader, names, data('relationships'), data('access')))
    if args.recheck_days is not None:
        report.extend(rechecks(records, data('market-research')['channels'], args.as_of, args.recheck_days))
    with os.fdopen(os.open(dest, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), 'w', encoding='utf-8-sig', newline='') as out:
        writer = csv.writer(out)
        writer.writerow(PLAN_FIELDS if args.cadence else FIELDS)
        writer.writerows([cell(v) for v in entry] for entry in report)
    print(json.dumps(dict(Counter(r[0] for r in report)), sort_keys=True))


if __name__ == '__main__':
    try:
        main()
    except (ValueError, OSError, csv.Error) as exc:
        raise SystemExit(f'Cannot create review queue: {exc}')
