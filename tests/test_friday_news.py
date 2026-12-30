import json
import unittest
from datetime import date, timedelta
from scripts import discovery_plan, newsrooms, research_review, weekly_search


class FridayNews(unittest.TestCase):
    def test_trial(self):
        for week in range(4):
            day = date(2027, 1, 1) + timedelta(weeks=week)
            sources = [dict(query=newsrooms.queries(t, day, 10)) for t in newsrooms.registry()]
            plan = weekly_search.friday_plan(sources, discovery_plan.stories(), day, 10, [])
            self.assertEqual(len(plan), 450)
            self.assertTrue(all(plan[s['query']] == 'publisher' for s in sources))
            leads = [q for q, group in plan.items() if group == 'lead']
            self.assertEqual(len(leads), 5)
            for term in ('exhibitor', 'sponsor', 'speaker', 'appoints', 'representative'):
                self.assertTrue(any(term in q for q in leads), term)
            custom = ['custom ' + str(n) for n in range(5)]
            plan = weekly_search.friday_plan(sources, discovery_plan.stories(), day, 10, custom)
            self.assertEqual([q.split(' after:')[0] for q,g in plan.items() if g == 'lead'], custom)

    def test_direct(self):
        data = json.loads((research_review.ROOT / 'data/market-research.json').read_text())
        def queue(day):
            rows = list(research_review.friday_news(data, date.fromisoformat(day), 10))
            self.assertTrue(all(len(row) == len(research_review.PLAN_FIELDS) for row in rows))
            self.assertEqual(len(rows), len(set(row[6] for row in rows)))
            return {row[7]: row[10] for row in rows if row[7]}
        tasks = queue('2027-01-01')
        for key in ('itic-americas-27', 'itic-americas-27-exhibitors', 'itic-americas-27-dates'):
            self.assertIn(key, tasks)
        self.assertIn('recap', queue('2027-03-05')['itic-americas-27'])
        self.assertNotIn('itic-americas-27', queue('2027-04-16'))
        self.assertTrue(all('Check dates' in tasks[key] for key in tasks if key.startswith('itic-americas-27')))

    def test_headlines(self):
        for title in ('Exhibitor list', 'Meet the speakers', 'Gold sponsor', 'Appoints a new director',
                      'In-country representative', 'Keynote panelist'):
            self.assertRegex(title, newsrooms.MATCH)
