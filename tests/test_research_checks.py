"""Exercise the real country tables, the staged reader and private candidate comparison."""
import copy
from datetime import date
from functools import lru_cache
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from scripts import generate, package_site, research_checks
from scripts import research_review as review

ROOT = Path(__file__).resolve().parents[1]


def data(name):
    return json.loads((ROOT / 'data' / (name + '.json')).read_text(encoding='utf-8'))


class Sources(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tracker = data('tracker')

    def test_real_links(self):
        research_checks.validate(ROOT, self.tracker, generate)

    def test_staged_reader_rejects_bad_research(self):
        with tempfile.TemporaryDirectory() as directory:
            from shutil import copytree
            root = Path(directory)
            for folder in ('data', 'assets', 'institutions', 'briefs'):
                copytree(ROOT / folder, root / folder)
            (root / 'index.html').write_bytes((ROOT / 'index.html').read_bytes())
            packaged = package_site.package(root)
            file = packaged / 'data' / 'market-research.json'
            original = json.loads(file.read_text(encoding='utf-8'))
            # Keep all builds and byte comparisons live. Reuse only successful
            # public-text checks for identical inputs during these mutations.
            check = lru_cache(maxsize=128)(generate.check_public_text)

            def check_text(text, label, approved_links=()):
                return check(text, label, frozenset(approved_links))

            with patch.object(generate, 'check_public_text', check_text):
                for table, key, value, reason in (
                    ('channels', 'checked', '2099-01-01', 'check after release date'),
                    ('channels', 'url', 'javascript:example', 'invalid source URL'),
                    ('metrics', 'scope', '', 'measure needs scope'),
                    ('metrics', 'period', '', 'measure needs period'),
                    ('metrics', 'method', 'unresolved-method', 'empty or unresolved source citation'),
                    ('metrics', 'us', 999999999999, 'value exceeds all destinations'),
                    ('routes', 'approval', '', 'payer rule needs approval'),
                    ('pathways', 'sources', ['missing'], 'empty or unresolved source citation'),
                    ('briefs', 'headlineSources', [], 'empty or unresolved source citation'),
                    ('briefs', 'records', ['IHB-9999999'], 'brief record does not serve this market'),
                    ('spotlight', 'metrics', ['ae-patient-2022', 'ae-medical-2021'], 'crosses periods'),
                    ('spotlight', 'metrics', ['ae-patient-2022', 'ae-patient-2022'], 'distinct measures'),
                    ('spotlight', 'metrics', ['ae-patient-2022', 'ky-usa-2025'], 'calculable U.S. shares'),
                ):
                    with self.subTest(table=table, key=key, value=value):
                        edited = copy.deepcopy(original)
                        row = edited[table] if table == 'spotlight' else edited[table][0]
                        row[key] = value
                        file.write_text(json.dumps(edited), encoding='utf-8')
                        with self.assertRaises(generate.DataError) as error:
                            package_site.validate_package(packaged)
                        self.assertIn(reason, str(error.exception))

    def test_directory_and_history_links(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / 'data').mkdir()
            for key in ('market-research', 'member-directory', 'institutions', 'tier2-institutions',
                        'access', 'relationships'):
                (root / 'data' / f'{key}.json').write_text(json.dumps(data(key)))
            for key, field, value in (('access', 'related', 'IHB-9999999'),
                                      ('relationships', 'related', 'IHB-9999999'),
                                      ('relationships', 'checked', '2000-01-01')):
                file = root / 'data' / f'{key}.json'
                original = file.read_text()
                obj = json.loads(original)
                obj[0][field] = value
                file.write_text(json.dumps(obj))
                with self.assertRaises(generate.DataError):
                    research_checks.validate(root, self.tracker, generate)
                file.write_text(original)


class ReviewQueue(unittest.TestCase):
    def setUp(self):
        self.item = {'id': 'IHB-0010', 'institutions': ['Example Center'],
                     'institution': 'Example Center', 'country': 'United Arab Emirates',
                     'partner': 'Partner Health', 'status': 'Announced',
                     'source_url': 'https://example.org/item', 'last_verified': '2026-12-01'}
        self.entry = {'Institution': 'Example Center', 'Country': 'UAE', 'Partner/Counterparty': 'Partner Health',
                      'Source URL': 'https://www.example.org/item/', 'Record ID': 'IHB-0010', 'Status': 'Announced'}

    def compare(self, **changes):
        row, = review.rows([self.item], [dict(self.entry, **changes)], ['Example Center'])
        self.assertEqual(len(row), len(review.FIELDS))
        return row

    def test_conflicts_do_not_promote(self):
        self.assertEqual(self.compare()[0], 'Already linked')
        self.assertEqual(self.compare(Status='Operational')[0], 'Status conflict')
        self.assertEqual(self.item['status'], 'Announced')
        self.assertEqual(self.compare(Country='Canada')[0], 'ID conflict')
        self.assertEqual(self.compare(Institution='Unknown')[0], 'Entity review')

    def test_directory_link_across_markets_is_not_a_match(self):
        self.assertEqual(self.compare(**{'Record ID': '', 'Country': 'Brazil'})[0], 'Check evidence')
        self.assertEqual(self.compare(**{'Record ID': '', 'Partner/Counterparty': 'Another partner'})[0],
                         'Possible overlap')

    def test_private_output_and_social_leads(self):
        result = self.compare(**{'Source URL': 'https://www.linkedin.com/in/example-person/'})
        self.assertEqual(result[0], 'Social review')
        self.assertNotIn('example-person', str(result))
        with self.assertRaises(ValueError):
            review.private_path(ROOT / 'data' / 'leads.csv')
        self.assertEqual(review.cell(' =1+1'), "' =1+1")

    def test_recheck_cutoff_is_inclusive_and_does_not_refresh(self):
        self.assertFalse(list(review.rechecks([self.item], [], date(2026, 12, 30), 30)))
        self.assertEqual(len(list(review.rechecks([self.item], [], date(2026, 12, 31), 30))), 1)
        self.assertEqual(self.item['last_verified'], '2026-12-01')

    def test_existing_report_in_history_does_not_become_an_operation(self):
        report = dict(id='supplement', institutions=['Example Center'], market='United Arab Emirates',
                      partner='Local Hospital', events=[dict(source='https://example.org/meeting', status='Signed')])
        entry = dict(self.entry, **{'Record ID': '', 'Source URL': 'https://example.org/meeting',
                                   'Status': 'Operational'})
        row, = review.rows([], [entry], ['Example Center'], [report])
        self.assertEqual((row[0], row[2], row[7]), ('History overlap', 'supplement', ''))
        self.assertEqual(report['events'][0]['status'], 'Signed')
        row, = review.rows([], [dict(entry, Country='Brazil')], ['Example Center'], [report])
        self.assertEqual(row[0], 'Check evidence')

    def test_access_and_tracker_event_links_are_compared(self):
        item = dict(self.item, events=[dict(source_url='https://example.org/renewal')])
        access = [dict(related=self.item['id'], urls=['https://example.org/clinic'])]
        for source in ('clinic', 'renewal'):
            lead = dict(self.entry, **{'Record ID': '', 'Source URL': 'https://example.org/' + source,
                                      'Partner/Counterparty': 'Alternative name'})
            row, = review.rows([item], [lead], ['Example Center'], [], access)
            self.assertEqual((row[0], row[2]), ('Possible overlap', 'IHB-0010'))

    def test_cadence_is_offline_complete_and_does_not_mark_anything_reviewed(self):
        sources = data('market-research')['channels']
        before = copy.deepcopy(sources)
        plan = list(review.worklist(sources, data('tracker')['records'], data('relationships'),
                                    set(data('institutions')), 'all'))
        self.assertEqual(sources, before)
        self.assertTrue(all(len(row) == len(review.PLAN_FIELDS) and row[-3:] == ['', '', ''] for row in plan))
        self.assertCountEqual((key for row in plan for key in row[7].split(' | ') if key),
                              [s['id'] for s in sources if not review.social(s['url'])])
        self.assertEqual({x[0] for x in plan}, {'daily', 'weekly', 'monthly'})
        self.assertEqual(len({(x[0], review.link_key(x[6])) for x in plan}), len(plan))
        monthly = next(row for row in plan if 'tc-nhib-original' in row[7])
        self.assertIn('tc-nhib-assumptions', monthly[7])
        self.assertEqual(monthly[0], 'monthly')
        cl = next(row for row in plan if 'cl-redsalud-concepcion' in row[7])
        self.assertIn('cl-cleveland-redsalud', cl[8])

    def test_bermuda_watch_uses_existing_weekly_service_page(self):
        records = data('tracker')['records']
        record = next(r for r in records if r['id'] == 'IHB-0083')
        for cadence in ('weekly', 'all', 'daily', 'monthly'):
            rows = review.worklist(data('market-research')['channels'], records,
                                   data('relationships'), set(data('institutions')), cadence)
            rows = list(rows)
            if cadence == 'weekly':
                self.assertIn('bm-rad', rows[0][7])
            watched = [dict(zip(review.PLAN_FIELDS, row)) for row in rows if 'bm-rad' in row[7].split(' | ')]
            if cadence in ('daily', 'monthly'):
                self.assertFalse(watched)
                continue
            self.assertEqual(len(watched), 1)
            row = watched[0]
            self.assertEqual(row['Cadence'], 'weekly')
            self.assertIn('IHB-0083', row['Related IDs'])
            self.assertEqual(row['Institution'], record['institution'])
            self.assertEqual(row['URL'], 'https://www.cancer.bm/clinical-services/oncology-and-radiation-therapy')
            self.assertIn(record['source_url'], row['Review task'])
            self.assertIn('Dana-Farber Brigham Cancer Center', row['Review task'])
            self.assertFalse(row['Outcome'] or row['Checked on'] or row['Evidence link'])

    def test_planner_handles_new_categories_and_never_exports_social_links(self):
        fake = dict(kind='Future category', url='https://example.org/hospital')
        with self.assertRaisesRegex(ValueError, 'Unclassified'):
            list(review.worklist([fake], [], [], set(), 'all'))
        private = dict(kind='Newsroom', url='https://linkedin.com/in/example-private-person/')
        rows = list(review.worklist([private], [], [], set(), 'all'))
        self.assertEqual(len(rows), 1)
        self.assertNotIn('example-private-person', str(rows))
        self.assertEqual(rows[0][4], 'Manual review')

class NewsEvidence(unittest.TestCase):
    def test_only_reviewed_editions_and_resolvable_milestones(self):
        original = data('market-research')
        tracker = data('tracker')
        read = generate.read_json
        for field, value in [
            ('end', '2026-10-19'), ('zone', 'unknown'), ('source', 'missing'),
            ('roles', [{'institution': 'Mayo Clinic', 'role': 'Sponsor', 'citation': 'missing'}]),
            ('roles', [{'institution': 'Mayo Clinic', 'role': 'Sponsor', 'citation': 'itic-americas-27'}]),
            ('roles', original['newsEvents'][0]['roles'] * 2),
            ('roles', [{'institution': 'Unknown', 'role': 'Sponsor'}]),
            ('move', {'IHB-0001': {'2026-04-02': 'people'}}),
        ]:
            with self.subTest(field=field):
                changed = copy.deepcopy(original)
                if field == 'move':
                    changed['newsMoves'] = value
                else:
                    changed['newsEvents'][0][field] = value
                def load(path, default):
                    return changed if path.name == 'market-research.json' else read(path, default)
                with patch.object(generate, 'read_json', load), self.assertRaises(generate.DataError):
                    research_checks.validate(ROOT, tracker, generate)
