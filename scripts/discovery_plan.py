"""Supplement the full publisher sweep with a rotating, open-web relationship audit."""
from datetime import timedelta
import json
import re
from pathlib import Path
import subprocess


def stories():
    entry = Path(__file__).with_name('news_sample.mjs')
    return json.loads(subprocess.check_output(['node', str(entry)], encoding='utf-8'))


def topic(story, partner=False):
    name = story['institution'].split(';')[0].removesuffix(' International')
    name = {'St. Jude Children’s Research Hospital': 'St. Jude',
            'Johns Hopkins Medicine': 'Johns Hopkins',
            'Mass General Brigham': 'Mass General'}.get(name, name)
    if partner:
        org = re.split(r' / | and |; |, | \(', story['partner'])[0]
        return f'"{name}" ' + ' '.join(org.split(' ')[:7])
    return f'"{name}" "{story["market"]}" (hospital OR partnership OR international OR agreement)'


def watch(rows, end, days, full=False):
    """Stable buckets even when the inventory grows or the year changes."""
    slot = (end.toordinal() // 7) % 4
    terms = sorted({topic(r, partner) for r in rows for partner in (False, True)
                    if '2024' <= r['date'] <= end.isoformat() and (not partner or r.get('partner'))})
    span = max(35, days + 25)
    window = f' after:{end - timedelta(days=span)} before:{end + timedelta(days=1)}'
    return [t + window for t in terms if full or sum(t.encode()) % 4 == slot]
