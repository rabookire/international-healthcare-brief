import unittest
from datetime import date, timedelta
from scripts import benchmark_budget, discovery_plan, newsrooms, search_budget, weekly_search


class Budget(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.rows = discovery_plan.stories()

    def test_four_week_trial(self):
        for n in range(4):
            day = date(2027,1,1) + timedelta(days=7*n)
            plan = benchmark_budget.archive_plan(self.rows, day)
            self.assertEqual(len(plan), 450)
            for target in newsrooms.registry():
                self.assertIn(newsrooms.queries(target, day, 10).split(' after:')[0] +
                              ' after:2023-12-31 before:' + str(day+timedelta(days=1)), plan)
            for name, size in [('new host',27), ('local language',20), ('outbound',10), ('lead',5)]:
                self.assertEqual(list(plan.values()).count(name),size)

    def test_duplicate_credit_and_variants(self):
        u = 'https://clinic.org/en/news/international-project'
        v = u.replace('/en/', '/es/')
        groups = {'a':'publisher','b':'lead'}
        receipts = [dict(q='a',status='results',links=[u]),dict(q='b',status='results',links=[u,v])]
        out = {'unverified':{u:['a','b'],v:['b']}}
        search_budget.annotate(out, groups, receipts)
        self.assertEqual(out['extra_only_urls'], [v])
        self.assertEqual(out['compare_links'], [[u,v]])
        rows = [dict(key=i,date='2025',source=url) for i,url in enumerate((u,v))]
        self.assertEqual([x['arm'] for x in benchmark_budget.score(rows,groups,receipts)],['baseline','added'])
        with self.assertRaises(ValueError):
            list(benchmark_budget.score(rows,groups,receipts[:1]))

    def test_supplement_cannot_claim_another_site(self):
        q = 'site:clinic.org news'
        r = weekly_search.reconcile([], [dict(q=q,status='results',links=['https://other.org/'])], watch=[q])
        self.assertEqual(r['audit_gaps'],1)
        self.assertFalse(r['unverified'])

    def test_later_baseline_is_early_detection(self):
        from scripts.search_impact import summarize
        runs = []
        for i in range(4):
            day = str(date(2027,1,1) + timedelta(days=7*i))
            report = dict(as_of=day, gaps=0, audit_gaps=0, attempted=450, sources=341,
                          budget={'attempted':{'partner':15}}, groups={'q':'partner'},
                          unverified={'url':['q']})
            events = [dict(id='new',kind='news',urls=['url'],baseline=False),
                      dict(id='early',kind='news',urls=['url'],baseline=i>0)]
            runs.append((report,dict(as_of=day, complete=True,events=events)))
        self.assertEqual(summarize(runs)['events'], {'incremental':['new'],'earlier':['early']})
        runs[0][1]['complete'] = False
        self.assertEqual(summarize(runs)['events']['unconfirmed'], ['new'])

    def test_trial_calendar_requires_exact_fridays(self):
        from scripts.search_impact import summarize, TRIAL_DATES
        def pair(day):
            return (dict(as_of=day, gaps=0, audit_gaps=0, attempted=450, sources=341,
                         budget={'attempted': {'lead': 5}}, groups={'q': 'lead'},
                         unverified={'url': ['q']}),
                    dict(as_of=day, complete=True, events=[
                        dict(id='story', kind='news', urls=['url'], baseline=False)]))
        runs = [pair(day) for day in sorted(TRIAL_DATES)]
        self.assertEqual(summarize(runs[::-1])['events']['incremental'], ['story'])
        wrong = pair('2027-01-23')
        for sample in (runs[:-1], runs[:-1] + [wrong], runs + [wrong]):
            result = summarize(sample)
            self.assertEqual(result['events'], {'unconfirmed': ['story']})
            self.assertEqual(result['missing_dates'], [] if len(sample) == 5 else ['2027-01-22'])
            self.assertEqual(result['unexpected_dates'], [] if len(sample) == 3 else ['2027-01-23'])
        with self.assertRaises(ValueError):
            summarize(runs + runs[:1])
