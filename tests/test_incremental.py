from datetime import date, timedelta
import csv
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

from scripts import benchmark_news as bench, listing_changes as delta, newsrooms as news
from scripts import weekly_search as weekly, discovery_plan as plan

DAY = date(2026, 12, 29)
ORIGIN = 'https://example.org'
ITEM = ORIGIN + '/story'


class ListingTests(unittest.TestCase):
    def test_supplement_is_bounded_and_respects_policy(self):
        calls = []
        def fetch(url):
            calls.append(url)
            if url.endswith('robots.txt'):
                return 'User-agent: *\nDisallow: /denied\nSitemap: https://example.org/news.xml'
            if url.endswith('rss'):
                return '<rss><channel><item><title>New</title><link>' + ITEM + '</link></item></channel></rss>'
            return ''.join('<link type="application/rss+xml" href="' + u + '">' for u in
                           ['https://other.org/feed', '/denied', '/rss', '/second'])
        listings = {}
        news.scan_host((ORIGIN, [ORIGIN + '/']), fetch, lambda n: None, listings)
        self.assertEqual(calls, [ORIGIN + '/robots.txt', ORIGIN + '/', ORIGIN + '/rss'])
        self.assertEqual(listings[ORIGIN + '/rss'], {ITEM: 'New'})

    def test_sitemap_and_atom_are_metadata(self):
        atom = '<feed><entry><title>Plan</title><link href="' + ITEM + '"/></entry></feed>'
        self.assertEqual(delta.parse_feed(atom, ORIGIN)[ITEM], 'Plan')
        sitemap = '<urlset><url><loc>' + ITEM + '</loc><lastmod>2026-12-15</lastmod></url></urlset>'
        self.assertEqual(delta.parse_feed(sitemap, ORIGIN)[ITEM], '2026-12-15')
        self.assertEqual(delta.parse_feed(sitemap, ORIGIN + '.other'), {})
        with self.assertRaises(ValueError):
            delta.parse_feed('<!DOCTYPE rss><rss/>', ORIGIN)

    def test_repeat_update_and_missing_page(self):
        first = delta.compare({ORIGIN: {ITEM: 'Plan'}}, {}, DAY)
        missing = delta.compare({}, first, DAY + timedelta(days=7))
        self.assertEqual(missing['history'], first['history'])
        same = delta.compare({ORIGIN: {ITEM: 'Plan'}}, missing, DAY + timedelta(days=14))
        self.assertEqual(same['counts'], {'repeat': 1})
        revised = delta.compare({ORIGIN: {ITEM: 'Opened'}}, same, DAY + timedelta(days=21))
        self.assertEqual(revised['changes'][ITEM]['state'], 'changed')
        with self.assertRaises(ValueError):
            delta.compare({}, first, DAY)


class ResearchTests(unittest.TestCase):
    def test_rotation_covers_full_audit_across_year_boundary(self):
        rows = [dict(institution='Clinic', market=str(i), partner='Hospital ' + str(i),
                     date='2024') for i in range(12)]
        runs = [plan.watch(rows, DAY + timedelta(days=7*i), 10) for i in range(4)]
        topics = [q.split(' after:')[0] for run in runs for q in run]
        self.assertEqual(len(set(topics)), 24)
        self.assertEqual(len(topics), len(plan.watch(rows, DAY, 10, True)))
        self.assertIn('after:2026-11-24 before:2026-12-30', runs[0][0])

    def test_audits_never_close_source_gaps_and_repeats_need_dispositions(self):
        src = [dict(reason='empty', query='site:example.org test')]
        row = dict(q='clinic', status='results', links=[ITEM])
        def check(changes=(), reviewed=()):
            return weekly.reconcile(src, [row], [ITEM], ['clinic'], changes, reviewed)
        self.assertEqual(check()['gaps'], 1)
        self.assertEqual(check()['carry'], [ITEM])
        self.assertEqual(check(reviewed=[ITEM])['carry'], [])
        self.assertEqual(check([ITEM], [ITEM])['priority'], [ITEM])
        self.assertEqual(weekly.reconcile(src, [], watch=['clinic'])['audit_gaps'], 1)

    def test_citation_precision_and_incomplete_runs(self):
        self.assertEqual(bench.window('2024', DAY), (date(2023,12,31), date(2024,12,31)))
        self.assertEqual(bench.window('2024-02', DAY)[1], date(2024,2,29))
        self.assertEqual(bench.window('2026-12-23', DAY)[1], date(2026,12,25))
        rows, routes = [{'source': ITEM}], [([], 'm', 'p')]
        hit = dict(q='m', status='results', links=[ITEM + '/#section'])
        with self.assertRaises(ValueError):
            list(bench.score(rows, routes, [hit], {}))
        result = list(bench.score(rows, routes, [hit, dict(q='p', status='empty', links=[])], {}))[0]
        self.assertTrue(result['geography'])
        self.assertFalse(result['registered'] or result['publisher'] or result['counterparty'])

    def test_replay_does_not_seed_first_announcement(self):
        events = [dict(institution='Clinic', market='Oman', partner='University',
                       date=day, key=day) for day in ['2025-01-01','2026-01-01']]
        result = bench.replay(events, DAY)
        self.assertFalse(result['2025-01-01'])
        self.assertTrue(result['2026-01-01'])
        changes = {ITEM: {'state': 'first', 'labels': {ORIGIN: 'New office in Oman'}}}
        self.assertEqual(list(delta.shortlist(changes, news.MATCH, events)), [ITEM])

    def test_offline_entry_point(self):
        root = Path(__file__).resolve().parents[1]
        with tempfile.TemporaryDirectory() as tmp:
            csv_path = Path(tmp) / 'scan.csv'
            subprocess.check_output([sys.executable, 'scripts/research_review.py', '--cadence', 'weekly',
                                     '--as-of', str(DAY), '--output', str(csv_path)], cwd=root)
            with csv_path.open(encoding='utf-8-sig') as f:
                self.assertEqual(len(weekly.plan(news.registry(), csv.DictReader(f), DAY, 10)), len(news.registry()))
            pending = subprocess.check_output([sys.executable, 'scripts/weekly_search.py', str(csv_path),
                                               '--as-of', str(DAY)], cwd=root)
            self.assertTrue(json.loads(pending))
