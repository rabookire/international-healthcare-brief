"""Exercise the real country tables, the staged reader and private candidate comparison."""
import copy
from datetime import date
import json
from pathlib import Path
import tempfile
import unittest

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
            original = data('market-research')
            for table, key, value in (
                ('channels', 'checked', '2099-01-01'),
                ('channels', 'url', 'javascript:example'),
                ('metrics', 'scope', ''),
                ('metrics', 'period', ''),
                ('metrics', 'method', 'unresolved-method'),
                ('metrics', 'us', 999999999999),
                ('routes', 'approval', ''),
                ('pathways', 'sources', ['missing']),
                ('briefs', 'headlineSources', []),
                ('briefs', 'records', ['IHB-9999999']),
            ):
                with self.subTest(table=table, key=key):
                    edited = copy.deepcopy(original)
                    edited[table][0][key] = value
                    file.write_text(json.dumps(edited), encoding='utf-8')
                    with self.assertRaises(generate.DataError):
                        package_site.validate_package(packaged)

            # A new edition cannot silently mix years or reuse a row twice.
            for ids in (['ae-patient-2022', 'ae-medical-2021'],
                        ['ae-patient-2022', 'ae-patient-2022'],
                        ['ae-patient-2022', 'ky-usa-2025']):
                edited = copy.deepcopy(original)
                edited['spotlight']['metrics'] = ids
                file.write_text(json.dumps(edited), encoding='utf-8')
                with self.assertRaises(generate.DataError):
                    package_site.validate_package(packaged)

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
