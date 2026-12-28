"""Exercise editorial validation and the actual files selected for public release."""
import csv
import io
import json
from pathlib import Path
import shutil
import tempfile
import unittest

from scripts import generate as g, package_site as packaging


MARKER = 'FICTIONAL_RAW_TEXT_MARKER'
POST = 'https://www.linkedin.com/posts/example-health_partnership-activity-1234567890123456789-AbCd/'
COMPANY = 'https://www.linkedin.com/company/example-health/'
PERSONAL = 'https://www.linkedin.com/in/example-person/'
ITEM = 'IHB-0999'
DAY = '2026-10-22'
SUMMARY = 'Example Health announced a proposed clinical collaboration.'


def row_text(**changes):
    values = [ITEM, 'Mayo Clinic', 'Example Health', 'Mexico', 'Americas', '',
              'T5', '', 'Announced', '', '', SUMMARY, 'Analysis: Scope is undetermined.',
              POST, 'Official LinkedIn', '2026-10-20', '2026-10-21', 'Added announcement.']
    text = io.StringIO()
    writer = csv.DictWriter(text, g.HEADERS)
    writer.writeheader()
    writer.writerow({**dict(zip(g.HEADERS, values)), **changes})
    return text.getvalue()


def evidence(**changes):
    review = dict(publisher='Example Health', organization_url=COMPANY, official_verified=True,
                  post_url=POST, post_date='2026-10-20', event_date=None, checked_date='2026-10-21',
                  paraphrase=SUMMARY, reviewed=True, supported_status='Announced',
                  canonical_id=ITEM, corroboration={'upgrade_checked': True, 'urls': []})
    return {ITEM: {'seed_kind': 'new', 'linkedin_review': {**review, **changes}}}


def validate(ev, **row):
    return g.validate_records(row_text(**row), ['Mayo Clinic'], ev, DAY)[0]


class OfficialAnnouncements(unittest.TestCase):
    def test_reviewed_announcement_preserves_unknown_month_and_exact_day(self):
        for date in (None, '2026-10', '2026-10-16'):
            with self.subTest(date=date):
                ev = evidence(event_date=date, corroboration={
                    'upgrade_checked': True, 'urls': ['https://example.org/news/article']})
                if date:
                    ev[ITEM]['event_date_month' if len(date)==7 else 'latest_event_date'] = date
                record = validate(ev)
                self.assertEqual(record['latest_event_date'] or record['latest_event_month'] or None, date)
                self.assertEqual(record['status'], 'Announced')
                self.assertIn('Example Health announced', record['source_note'])
                self.assertFalse(record['operational_date'])
        verified = validate(evidence(event_date='2026-10-19', organization_url=COMPANY+'home/'),
                            **{'Announcement date': '2026-10-19'})
        self.assertEqual(verified['latest_event_date'], '2026-10-19')

    def test_each_review_field_is_required_and_must_be_consistent(self):
        for key in evidence()[ITEM]['linkedin_review']:
            ev = evidence()
            del ev[ITEM]['linkedin_review'][key]
            with self.subTest(missing=key), self.assertRaises(g.DataError):
                validate(ev)
        for key, bad in [
            ('publisher', ' '), ('official_verified', 1), ('reviewed', False),
            ('paraphrase', 'Different factual claim.'), ('paraphrase', 'x'*321),
            ('post_url', COMPANY), ('organization_url', PERSONAL),
            ('organization_url', COMPANY.replace('example-health', 'different-health')),
            ('canonical_id', 'IHB-1000'), ('checked_date', DAY), ('post_date', None),
            ('event_date', '2026-10-20'), ('supported_status', 'Operational'),
            ('corroboration', {'upgrade_checked': False, 'urls': []}),
            ('corroboration', {'upgrade_checked': True, 'urls': [PERSONAL]}),
            ('corroboration', {'upgrade_checked': True, 'urls': ['https://example.org']}),
            ('full_text', MARKER),
        ]:
            with self.subTest(field=key, bad=bad), self.assertRaises(g.DataError):
                validate(evidence(**{key: bad}))
        with self.assertRaises(g.DataError):
            validate(evidence(checked_date='2026-10-18'), **{'Last verified': '2026-10-18'})
        with self.assertRaises(g.DataError):
            validate(evidence(event_date='2026-10-21'), **{'Announcement date': '2026-10-21'})

    def test_social_source_cannot_establish_operations_or_impersonate_primary(self):
        for status in g.STATUSES-{'Announced'}:
            with self.subTest(status=status), self.assertRaises(g.DataError):
                validate(evidence(), Status=status)
        for key, value in [('facility_status', 'Under construction'), ('verified_status', 'Operational'),
                           ('unstructured_backup', 'Copied source material'),
                           ('sources', [{'url': PERSONAL, 'type': 'Primary'}]),
                           ('events', [{'date': DAY, 'summary': 'Milestone', 'source_url': POST}])]:
            ev = evidence()
            ev[ITEM][key] = value
            with self.subTest(field=key), self.assertRaises(g.DataError):
                validate(ev)
        for url in (PERSONAL, COMPANY, POST+'?tracking=1', POST.replace('.com/', '.com.example/'),
                    POST.replace('example-health_', 'different-health_'), 'https://lnkd.in/short'):
            with self.subTest(url=url), self.assertRaises(g.DataError):
                validate(evidence(post_url=url), **{'Source URL': url})
        for url in (PERSONAL, POST):
            with self.subTest(primary=url), self.assertRaises(g.DataError):
                validate({ITEM: {'seed_kind': 'new'}}, **{'Source URL': url, 'Source type': 'Primary'})


def write(root, name, content):
    path = root/name
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(content, encoding='utf-8')
    return path


class StagedSite(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)

    def synthetic_reader(self):
        write(self.root, 'index.html', '<title>Reader</title>')
        write(self.root, 'data/release.json', json.dumps({'as_of': DAY}))
        write(self.root, 'data/tracker.csv', row_text())
        write(self.root, 'data/evidence.json', json.dumps(evidence()))
        shutil.copyfile(g.ROOT/'data/institutions.json', self.root/'data/institutions.json')
        outputs, _ = g.build(self.root, DAY)
        for path, content in outputs.items():
            write(self.root, path.relative_to(self.root), content)

    def test_entire_current_site_excludes_working_files(self):
        for path in packaging.public_paths(g.ROOT):
            if path.is_file():
                target = self.root/path.relative_to(g.ROOT)
                target.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(path, target)
        expected = ['care/index.html', 'care/services/index.html', 'activity/index.html',
                    'sources/index.html', 'data/access.json', 'data/relationships.json',
                    'data/market-research.json', 'data/member-directory.json', 'data/tier2-institutions.json',
                    'data/briefs.json', 'data/coverage.json', 'assets/world.geojson',
                    'assets/app.mjs', 'assets/icons/LICENSE.txt']
        for name in expected:
            if not (self.root/name).exists() and name.startswith(('care/', 'activity/', 'sources/', 'data/')):
                write(self.root, name, '[]' if name.endswith('.json') else 'Reader')
        excluded = ['data/held-candidates.json', 'data/unexpected.json', 'data/export.csv',
                    'data/subdir/release.json', 'assets/source.json', 'assets/private/leads.js',
                    'assets/unpublished.mjs.map', 'assets/.local.js', 'care/research.md',
                    'sources/draft/index.html', 'RUNBOOK.md']
        for name in excluded:
            write(self.root, name, MARKER)
        out = packaging.package(self.root)
        for name in expected:
            self.assertTrue((out/name).is_file(), name)
        for name in excluded:
            self.assertFalse((out/name).exists(), name)
        for path in out.rglob('*'):
            if path.is_file():
                self.assertNotIn(MARKER.encode(), path.read_bytes(), str(path))

    def test_poisoned_release_never_replaces_last_good_package(self):
        self.synthetic_reader()
        out = packaging.package(self.root)
        original = (out/'data/tracker.json').read_bytes()
        record = json.loads(original)['records'][0]
        self.assertEqual(record['status'], 'Announced')
        self.assertEqual(record['linkedin_review']['post_url'], POST)
        self.assertFalse(record['operational_date'])
        for name in ('data/tracker.md', 'institutions/mayo-clinic.md'):
            self.assertIn(f'[Example Health on LinkedIn]({POST})', (out/name).read_text())
        raw = json.dumps({'rows': [{'linkedin_archive': {'full_text': MARKER}}]})
        for name, payload in [
            ('data/market-research.json', raw),
            ('data/member-directory.json', '{"items":[{"raw\\u0054ext":"redacted"}]}'),
            ('data/relationships.json', json.dumps([{'source_url': POST, 'status': 'Operational'}])),
            ('data/access.json', '{"nested":[{"apiKey":"redacted"}]}'),
            ('data/access.json', '[{"other":{"full_post":"redacted"}}]'),
            ('data/access.json', '{"rows":[{"linkedinPostText":"redacted"}]}'),
            ('data/access.json', '{"nested":[{"clientSecret":"redacted"}]}'),
            ('data/access.json', '{"nested":[{"held_candidates":[]}]}'),
            ('data/access.json', '{"same":[],"same":[]}'),
            ('data/coverage.json', '[{"institution":"Mayo Clinic","other":[{"privateNotes":1}]}]'),
            ('data/evidence.json', json.dumps({ITEM: {**evidence()[ITEM], 'other': [json.loads(raw)]}})),
            ('data/tracker.csv', row_text(**{'Change log': MARKER})),
            ('data/tracker.json', raw), ('data/briefs.json', raw), ('data/tracker.md', MARKER),
            ('assets/places.json', raw), ('assets/leak.mjs', MARKER), ('assets/icon.png', MARKER),
            ('assets/raw-text.js', 'nothing'), ('activity/index.html', PERSONAL),
            ('sources/index.html', 'linkedin%5Farchive'), ('index.html', 'raw&#95;text'),
        ]:
            with self.subTest(file=name, payload=payload[:50]):
                path = self.root/name
                previous = path.read_bytes() if path.is_file() else None
                write(self.root, name, payload)
                with self.assertRaises(g.DataError):
                    packaging.package(self.root)
                self.assertEqual((out/'data/tracker.json').read_bytes(), original)
                self.assertFalse(list(self.root.glob('.ihb-stage-*')))
                if previous is None:
                    path.unlink()
                else:
                    path.write_bytes(previous)
