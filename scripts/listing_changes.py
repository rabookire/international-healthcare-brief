"""Compare listing metadata only. Neither transport dates nor presence qualify a story."""
from datetime import date
import json
import os
import re
from xml.etree import ElementTree


def parse_feed(text, origin):
    """Read one same-origin RSS/Atom or news sitemap. Never follow nested documents."""
    if re.search(r'<!DOCTYPE|<!ENTITY', text, re.I):
        raise ValueError('Unsupported feed')
    try:
        root = ElementTree.fromstring(text)
    except ElementTree.ParseError as err:
        raise ValueError('Invalid feed') from err
    items = {}
    for e in root:
        for item in ([e] if e.tag.split('}')[-1] != 'channel' else e):
            if item.tag.split('}')[-1] not in ('item', 'entry', 'url'):
                continue
            fields = {}
            for field in item.iter():
                name = field.tag.split('}')[-1]
                if name == 'link' and field.get('rel', 'alternate') != 'alternate':
                    continue
                fields[name] = (field.get('href') or field.text or '').strip()
            url = fields.get('loc') or fields.get('link', '')
            if url.startswith(origin + '/') and len(url) < 500:
                label = ' '.join(fields.get(k, '') for k in
                                 ('title', 'pubDate', 'published', 'updated', 'publication_date', 'lastmod'))
                items[url] = ' '.join(label.split())[:400]
    return items


def compare(listings, prior, day):
    if prior and date.fromisoformat(prior['as_of']) >= day:
        raise ValueError('Prior snapshot must predate this run')
    history = dict(prior.get('history', {}))
    current, counts = {}, {}
    for page, listing in listings.items():
        for url, label in listing.items():
            entry = current.setdefault(url, {})
            entry[page] = label
    changes = {}
    for url, labels in current.items():
        previous = history.get(url, {})
        state = 'first' if not previous else (
            'changed' if any(previous.get(k) != v for k, v in labels.items()) else 'repeat')
        counts[state] = counts.get(state, 0) + 1
        if state != 'repeat':
            changes[url] = dict(state=state, labels=labels)
        history[url] = {**previous, **labels}
    return dict(as_of=day.isoformat(), counts=counts, history=history, changes=changes)


def shortlist(changes, match, targets):
    # Include location-led headlines and new facilities even without partnership terms.
    markets = {t['market'] for t in targets if t['market'] != 'Global'}
    place = re.compile(r'(?<![a-z])(?:' + '|'.join(re.escape(m).replace(r'\ ', r'[ _-]+')
                                                     for m in sorted(markets)) + r')(?![a-z])', re.I)
    activity = re.compile(r'co.develop|representative|liaison|connected.member|'
                          r'(?:expand|launch|open|new).{0,85}(?:clinic|office|centre|center|treatment)', re.I)
    for url, item in changes.items():
        text = url + ' ' + ' '.join(item['labels'].values())
        if item['state'] == 'changed' or match.search(text) or place.search(text) or activity.search(text):
            yield url


def save(dest, listings, previous, day, match, targets):
    prior = json.loads(previous.read_text(encoding='utf-8')) if previous else {}
    result = compare(listings, prior, day)
    result['shortlist'] = list(shortlist(result['changes'], match, targets))
    result['pages'] = {url: len(links) for url, links in listings.items()}
    with os.fdopen(os.open(dest, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), 'w', encoding='utf-8') as f:
        json.dump(result, f, ensure_ascii=False)
