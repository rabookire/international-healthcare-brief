import unittest
from datetime import date, timedelta

from scripts import newsrooms as news
from scripts.research_review import PLAN_FIELDS
from scripts.weekly_search import plan, reconcile

END = date(2026, 12, 29)


def worklist(targets, scans=None):
    return [dict(zip(PLAN_FIELDS, row)) for row in news.discovery(targets, END, results=scans)]


class Weekly(unittest.TestCase):
    def setUp(self):
        self.targets = [dict(role='Partner', publisher='Hospital', market='Canada',
                             url='https://hospital.ca/' + str(i)) for i in range(5)]
        self.targets[-1]['role'] = 'Payer'
        self.rows = worklist(self.targets, {
            t['url']: (s, {}) for t, s in zip(self.targets, [
                'Check manually • robots exclusion', '0 matching links', '26 matching links',
                '2 matching links', '3 matching links'])})

    def test_archive_confirmation_never_skips_required_fallback(self):
        for row in self.rows:
            row.update({'Outcome': 'archive checked', 'Checked on': str(END),
                        'Evidence link': 'https://hospital.ca/press'})
        self.rows[-1]['Evidence link'] = 'https://hospital.ca.example.org/news'
        sources = plan(self.targets, self.rows, END, 10)
        result = reconcile(sources, [])
        self.assertEqual(result['routes'], dict(inaccessible=1, empty=1, capped=1, direct=1, unconfirmed=1))
        self.assertEqual(result['gaps'], 4)
        self.assertEqual(result['searches'], 2)
        self.rows[3]['Checked on'] = '2026-12-28'
        self.assertEqual(plan(self.targets, self.rows, END, 10)[3]['reason'], 'unconfirmed')

    def test_full_registry_unscanned_defaults_to_search(self):
        targets = news.registry()
        self.assertGreaterEqual(len(targets), 341)
        rows = worklist(targets + [dict(targets[0], role='Outcomes')])
        sources = plan(targets, rows, END, 10)
        result = reconcile(sources, [])
        self.assertEqual(result['gaps'], len(targets))
        self.assertEqual(result['attempted'], 0)
        self.assertEqual(len(result['pending']), len(set(news.queries(t, END, 10) for t in targets)))
        receipts = [dict(q=q, status='empty', links=[]) for q in result['pending']]
        done = reconcile(sources, receipts)
        self.assertEqual(done['outcomes'], {'empty': len(targets)})
        self.assertEqual(done['pending'], [])
        self.assertFalse(done['unverified'])

    def test_incomplete_swapped_or_stale_rejected(self):
        for rows in [self.rows[1:], self.rows[:-1] + self.rows[:1],
                     [dict(self.rows[0], Publisher='Another')] + self.rows[1:]]:
            with self.assertRaises(ValueError):
                plan(self.targets, rows, END, 10)
        with self.assertRaises(ValueError):
            plan(self.targets, self.rows, END + timedelta(days=1), 10)
        with self.assertRaises(ValueError):
            plan(self.targets, self.rows, END, 17)

    def test_only_retry_errors_once_and_keep_attribution(self):
        sources = plan(self.targets, self.rows, END, 10)
        a, b = reconcile(sources, [])['pending']
        link = 'https://www.hospital.ca/press'
        error = dict(q=b, status='error', links=[])
        receipts = [dict(q=a, status='results', links=[link, link]), error]
        result = reconcile(sources, receipts)
        self.assertEqual(result['pending'], [b])
        self.assertEqual(result['gaps'], 1)
        failed = reconcile(sources, receipts + [error])
        self.assertEqual(failed['pending'], [])
        self.assertEqual(failed['gaps'], 1)
        done = reconcile(sources, receipts + [dict(q=b, status='results', links=[link])])
        again = reconcile(sources, receipts + [dict(q=b, status='results', links=[link])], done['unverified'])
        self.assertEqual(again['unverified'], done['unverified'])
        self.assertEqual(again['seen_before'], [link])
        self.assertEqual(done['gaps'], 0)
        self.assertEqual(done['unverified'], {link: [a, b]})
        self.assertEqual(len(done['ledger']), 5)
        for bad in [dict(error, q='yesterday'), receipts[0], dict(error, status='results')]:
            with self.assertRaises(ValueError):
                reconcile(sources, receipts + [bad])
        with self.assertRaises(ValueError):
            reconcile(sources, receipts + [error, error])

    def test_other_domain_is_a_gap(self):
        sources = plan(self.targets, self.rows, END, 10)
        q = sources[0]['query']
        result = reconcile(sources, [dict(q=q, status='results', links=['https://other.ca'])])
        self.assertEqual(result['outcomes'], {'off-site': 4, 'pending': 1})
        self.assertEqual(result['gaps'], 5)
        self.assertFalse(result['unverified'])
