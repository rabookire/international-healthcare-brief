"""Check the joins the market, clinical and source views depend on, without a network."""
from datetime import date
from math import isfinite
import re
from urllib.parse import urlsplit
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError


def validate(root, tracker, g):
    """Validate the packaged reader, including sources used only by a country brief."""
    def require(condition, issue):
        if not condition:
            raise g.DataError('Research: ' + issue)

    def read(name):
        path = root / 'data' / (name + '.json')
        require(path.is_file(), f'missing {name}.json')
        return g.read_json(path, None)

    def required(row, fields, label):
        require(isinstance(row, dict), f'invalid {label}')
        for field in fields.split():
            require(isinstance(row.get(field), str) and row[field].strip(), f'{label} needs {field}')

    def index(rows, label, field='id'):
        require(isinstance(rows, list) and rows, f'missing {label}')
        result = {}
        for row in rows:
            required(row, field, label)
            key = row[field]
            require(key not in result, f'duplicate {label} {field}')
            result[key] = row
        return result

    def url(value, label):
        require(isinstance(value, str) and not re.search(r'[\s\\]', value), f'invalid {label} URL')
        u = urlsplit(value)
        require(u.scheme == 'https' and u.hostname and not u.username and not u.password,
                f'invalid {label} URL')

    def checked(value):
        g.iso(value, 'research check', True)
        require(value <= tracker['generated_as_of'], 'check after release date')

    def dated(value, limit):
        # Keep the original year, month or day precision.
        require(isinstance(value, str) and re.fullmatch(r'\d{4}(-\d{2}(-\d{2})?)?', value),
                'invalid event date')
        try:
            date.fromisoformat(value + {4: '-01-01', 7: '-01', 10: ''}[len(value)])
        except ValueError as exc:
            raise g.DataError('Invalid research event date') from exc
        require(value <= limit[:len(value)], 'future event in historical evidence')

    def refs(values):
        require(isinstance(values, list) and values and
                all(isinstance(s, str) and s in sources for s in values),
                'empty or unresolved source citation')

    records = {r['id']: r for r in tracker['records']}
    def matches(record_id, market):
        r = records.get(record_id)
        return r and market in r.get('covered_countries', [r['country']])

    data, directory = read('market-research'), read('member-directory')
    require(isinstance(data, dict) and isinstance(directory, dict), 'missing research or directory')
    checked(data.get('checked'))
    checked(directory.get('checked'))
    sources = index(data.get('channels'), 'source')
    members = index(directory.get('members'), 'institution', 'name')
    require(set(members) == set(read('institutions') + read('tier2-institutions')),
            'directory and institution roster differ')
    seen = set()
    for s in sources.values():
        required(s, 'publisher title market kind url', 'source')
        url(s['url'], 'source')
        checked(s.get('checked'))
        require(s['url'] not in seen, 'duplicate source URL')
        seen.add(s['url'])
        require(not s.get('institution') or s['institution'] in members, 'unknown institution')
    refs([directory.get('source')])
    for member in members.values():
        refs(member.get('sources'))
        require(all(sources[i].get('institution') == member['name'] for i in member['sources']),
                'directory source belongs to another institution')

    for brief in index(data.get('briefs'), 'brief', 'market').values():
        refs(brief.get('headlineSources'))
        require(isinstance(brief.get('facts'), list), 'missing brief facts')
        for fact in brief['facts']:
            required(fact, 'label text', 'brief fact')
            refs(fact.get('sources'))
        require(isinstance(brief.get('records'), list) and
                all(matches(i, brief['market']) for i in brief['records']),
                'brief record does not serve this market')
    metrics = index(data.get('metrics'), 'measure')
    for metric in metrics.values():
        required(metric, 'market scope period unit group label where detail source', 'measure')
        refs([metric['source']])
        if metric.get('method'):
            refs([metric['method']])
        require(sources[metric['source']]['market'] == metric['market'], 'measure market mismatch')
        for entry in [metric, *metric.get('parts', [])]:
            total, us = entry.get('all'), entry.get('us')
            require(total is not None or us is not None, 'measure has no values')
            for n in (total, us):
                require(n is None or (type(n) in (int, float) and isfinite(n) and n >= 0),
                        'invalid measured value')
            require(total is None or us is None or us <= total, 'U.S. value exceeds all destinations')
    if 'spotlight' in data:
        pick = data['spotlight']
        required(pick, 'title headline', 'home spotlight')
        keys = pick.get('metrics')
        require(isinstance(keys, list) and 2 <= len(keys) <= 4 and
                all(isinstance(k, str) and k in metrics for k in keys) and len(set(keys)) == len(keys),
                'spotlight needs two to four distinct measures')
        cohort = set()
        for key in keys:
            m = metrics[key]
            cohort.add((m['market'], m['period'], m['scope']))
            require(m.get('all') and m.get('us') is not None, 'spotlight needs calculable U.S. shares')
        require(len(cohort) == 1, 'spotlight crosses periods, markets or programs')
    require(isinstance(data.get('routes'), list) and data['routes'], 'missing payer rules')
    for route in data['routes']:
        required(route, 'market payer eligibility approval us limits', 'payer rule')
        refs(route.get('sources'))
    for item in index(data.get('pathways'), 'clinical pathway').values():
        required(item, 'market service payer basis rule authority limit', 'clinical pathway')
        refs(item.get('sources'))
        for event in item['events']:
            refs(event.get('sources'))
            dated(event.get('date'), tracker['generated_as_of'])

    linked = set()
    for entry in index(read('access'), 'access entry').values():
        key = entry.get('related')
        require(key in records and key not in linked, 'missing or repeated access record')
        linked.add(key)
        require(entry.get('institution') in records[key]['institutions'] and entry.get('markets') and
                all(matches(key, market) for market in entry['markets']), 'access record mismatch')
        checked(entry.get('checked'))
        require(entry.get('url') in entry.get('urls', []), 'missing main access citation')
        for link in entry['urls']:
            url(link, 'access')
    histories = index(read('relationships'), 'relationship history')
    for rel in histories.values():
        checked(rel.get('checked'))
        names = rel.get('institutions')
        require(names and all(n in members for n in names), 'unknown institution in history')
        key = rel.get('related')
        if key:
            require(matches(key, rel.get('market')) and set(names).intersection(records[key]['institutions']),
                    'history record mismatch')
        if 'localAppointment' in rel:
            require(rel['localAppointment'] is True and key and 'T6' in rel['activity']
                    and len(rel.get('markets', [rel['market']])) == 1,
                    'a local appointment must identify a single market and associated service')
        require(isinstance(rel.get('events'), list) and rel['events'], 'empty history')
        for event in rel['events']:
            required(event, 'publisher summary source', 'historical event')
            require(event.get('dateKind') in ('event', 'report'), 'invalid event date basis')
            require(event.get('status') in ('Announced', 'Signed', 'Delivered', 'Listed',
                    'Referral', 'Rule', 'Statistics', 'Update'), 'unknown event status')
            if 'facilityPlan' in event:
                require(event['facilityPlan'] is True and event['status'] == 'Announced'
                        and not event.get('corroboration') and 'plans to build' in event['summary'].lower(),
                        'facility plans must explicitly describe a planned build')
            if 'tactics' in event:
                tags = event['tactics']
                require(isinstance(tags, list) and tags and all(t in rel['activity'] for t in tags),
                        'event tactics must belong to the relationship')
            dated(event.get('date'), rel['checked'])
            url(event['source'], 'historical event')

    # News moves point to one existing milestone, never a whole relationship.
    moves = data.get('newsMoves')
    require(isinstance(moves, dict), 'missing news moves')
    for key, selections in moves.items():
        item = records.get(key) or histories.get(key)
        require(item and isinstance(selections, dict) and selections, 'invalid news reference')
        for day, category in selections.items():
            events = [e for e in item['events'] if e['date'] == day and not e.get('corroboration')]
            require(len(events) == 1 and category in ('people', 'business', 'past'),
                    'ambiguous or missing news milestone')
            if category == 'past':
                require(events[0].get('status') == 'Delivered' and 'cons' in item.get('activity', []),
                        'past conference needs documented participation')

    editions = set()
    for event in index(data.get('newsEvents'), 'conference').values():
        required(event, 'title start end zone source dates', 'conference')
        refs([event['source'], event['dates']])
        source = sources[event['source']]
        require(source['market'] == sources[event['dates']]['market'] and
                source['kind'] == 'Conference', 'invalid conference evidence')
        for field in ('start', 'end'):
            g.iso(event[field], 'conference date', True)
        require(event['start'] <= event['end'], 'reversed conference dates')
        try:
            ZoneInfo(event['zone'])
        except (ValueError, ZoneInfoNotFoundError) as exc:
            raise g.DataError('Unknown conference time zone') from exc
        edition = (event['title'], source['market'], event['start'])
        require(edition not in editions, 'duplicate conference edition')
        editions.add(edition)
        for role in index(event.get('roles'), 'conference role', 'institution').values():
            required(role, 'role', 'conference participant')
            require(not ('citation' in role and 'citations' in role), 'ambiguous conference evidence')
            citations = role.get('citations', [role.get('citation', event['source'])])
            refs(citations)
            require(len(citations) == len(set(citations)), 'duplicate conference role source')
            for citation in citations:
                role_source = sources[citation]
                require(role_source['market'] == source['market'] and
                        role_source['kind'] == 'Conference' and role['institution'] in members and
                        role['institution'] in [role_source['institution'], *role_source.get('institutions', [])],
                        'unknown or unsupported conference participant')
            if 'history' in role:
                history = histories.get(role['history'])
                require(history and history['market'] == source['market'] and
                        role['institution'] in history['institutions'] and
                        history['partner'] == event['title'] and
                        any(event['start'].startswith(e['date']) and not e.get('corroboration')
                            for e in history['events']), 'unrelated conference history')
