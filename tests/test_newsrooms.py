import json
from datetime import date
from http.client import IncompleteRead
from pathlib import Path
from threading import Barrier, BoundedSemaphore
import unittest
from urllib.parse import unquote_plus, urlsplit
from unittest.mock import patch

from scripts import newsrooms as news
from scripts.research_review import PLAN_FIELDS, cell

DATA = Path(__file__).resolve().parents[1] / 'data'
END = date(2026, 12, 29)


class Discovery(unittest.TestCase):
    def test_registry(self):
        targets = news.registry()
        members = json.loads((DATA / 'member-directory.json').read_text())['members']
        self.assertEqual({t['publisher'] for t in targets if t['role'] == 'US'},
                         {m['name'] for m in members})
        for role in ('Embassy', 'Ministry'):
            self.assertEqual({t['market'] for t in targets if t['role'] == role},
                             {'Bahrain', 'Kuwait', 'Qatar', 'Saudi Arabia', 'Oman', 'United Arab Emirates'})
        self.assertGreaterEqual(len({t['market'] for t in targets if t['role'] == 'Partner'}), 79)
        for t in targets:
            self.assertTrue(t['url'].startswith('https://') and urlsplit(t['url']).hostname)
        rows = list(news.discovery(targets, END))
        self.assertEqual(len(rows), len(targets))
        for row in rows:
            self.assertEqual(len(row), len(PLAN_FIELDS))
            self.assertEqual(row[-3:], ['', '', ''])
            self.assertIn('after:2026-12-19 before:2026-12-30', unquote_plus(row[10]))

    def test_reports_and_sources(self):
        d = json.loads((DATA / 'market-research.json').read_text())
        targets = list(news.outcome_targets(d['channels']))
        domains = {urlsplit(t['url']).hostname for t in targets}
        self.assertTrue({'healthcouncil.bm','cinico.ky','moh.gov.om','mof.gov.kw','moh.gov.sa'} <= domains)
        self.assertIn('overseas claims', news.queries(targets[0], END, 10))
        m = {r['id']:r for r in d['metrics']}
        self.assertEqual(m['om-moh-2024']['all'], 1682 - 1113)
        self.assertIsNone(m['om-moh-2024']['us'])
        self.assertEqual((m['om-moh-2025']['us'], m['om-moh-2025']['all']), (1, 398))
        for key in ('bm-people-22', 'bm-paid-22'):
            self.assertIsNone(m[key]['us'])

    def test_manual_fallback_no_automatic_approval(self):
        origin = 'https://example.org'
        url = origin + '/news'
        t = dict(url=url,role='Ministry',publisher='Ministry',market='Oman')
        def page(u):
            if u.endswith('robots.txt'):
                return 'User-agent: *\nDisallow: /excluded'
            if u.endswith('broken'):
                raise IncompleteRead(b'')
            return ('<a href="/new#id">=Partnership</a><a href="/old">Agreement</a>'
                    '<a href="https://other.example/new">Agreement</a>')
        result = news.scan_host((origin,[url,origin+'/excluded',origin+'/broken']),page,lambda n: None)
        self.assertIn('exclusion',result[origin+'/excluded'][0])
        self.assertIn('manually',result[origin+'/broken'][0])
        rows = list(news.discovery([t,t],END,results=result,known={origin+'/old'}))
        leads = [r for r in rows if r[4]=='Unverified link']
        self.assertEqual([r[6] for r in leads],[origin+'/new'])
        self.assertFalse(cell(leads[0][5]).startswith('='))
        self.assertEqual(leads[0][-3:],['','',''])

    def test_private_addresses_rejected(self):
        with patch.object(news.socket,'getaddrinfo',return_value=[(None,None,None,None,('127.0.0.1',443))]):
            with self.assertRaises(ValueError):
                news.read('https://example.org/')

    def test_crawl_waits_overlap_without_holding_a_read_slot(self):
        origins = ['https://a.example', 'https://b.example']
        targets = [dict(url=o + '/news') for o in origins]
        calls = []
        slot = BoundedSemaphore(1)
        waiting = Barrier(2, timeout=3)
        scan_host = news.scan_host

        def fetch(url):
            if slot.acquire(blocking=False):
                slot.release()
                self.fail('read outside the shared limit')
            calls.append(url)
            if url.endswith('/robots.txt'):
                return 'User-agent: *\nCrawl-delay: 2\nDisallow: /restricted'
            if url.endswith('/rss'):
                return '<rss><channel/></rss>'
            return ('<link type="application/rss+xml" href="/restricted">'
                    '<link type="application/rss+xml" href="/rss">')

        def wait(delay):
            self.assertEqual(delay, 2)
            waiting.wait()  # Both hosts must be able to wait with just one read slot.

        def host(batch, fetch, listings):
            return scan_host(batch, fetch, wait, listings)

        with (patch.object(news, 'MAX_READS', 1), patch.object(news, 'read', fetch),
              patch.object(news, 'BoundedSemaphore', return_value=slot) as limit,
              patch.object(news, 'scan_host', host)):
            listings = {}
            result = news.scan(targets + targets, listings)
        limit.assert_called_once_with(1)
        self.assertCountEqual(calls[:2], [o + '/robots.txt' for o in origins])
        self.assertCountEqual(calls[2:4], list(result))
        self.assertCountEqual(calls[4:], [o + '/rss' for o in origins])
        self.assertEqual(list(listings), [o + path for o in origins for path in ('/news', '/rss')])
        self.assertEqual(list(result), [t['url'] for t in targets])
