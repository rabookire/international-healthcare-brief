"""Allocate the 450 distinct weekly queries without dropping a publisher."""
from collections import Counter
from datetime import timedelta
import re
from urllib.parse import urlsplit

if __package__:
    from . import discovery_plan
else:
    import discovery_plan

# Hosts missing from the original registry, including departmental publications.
HOSTS = """theweeklysource.com.au TLC Healthcare Mayo
spa.gov.sa healthcare agreements hospital
ragoninstitute.org international collaboration
wchscu.cn 美国 医院 合作
tjh.com.cn 美国 合作
m42.ae Cleveland Clinic partnership
wam.ae hospital partnership USA
jiahui.com hospital international collaboration
sites.duke.edu global health international surgery
jhah.com health center services
qiddiya.com healthcare
surgery.duke.edu international partnership
redsalud.cl convenio hospital Estados Unidos
loda.gov.ua лікарня США
ucc.ie UPMC cancer
who.int childhood cancer medicines
projectpolaris.gd hospital partnership
clinicaltrials.gov St Jude international pediatric
ortho.duke.edu international training
salud.gob.ec convenio salud hospital
paho.org childhood cancer medicines
inversionistas.medicasur.com.mx Mayo Clinic
unibe.edu.do hospital pediatría
medschool.duke.edu global health partnership
afro.who.int St Jude cancer
sharjah24.ae healthcare cooperation
ir.care.med.sa hospital international agreement""".splitlines()

LOCAL = """site:spa.gov.sa تعاون مستشفى جامعة الولايات المتحدة
site:moh.gov.sa اتفاقية شراكة مستشفى أمريكي
site:doh.gov.ae شراكة كليفلاند علاج
site:wchscu.cn 克利夫兰 梅奥 医院
site:zjuch.cn 波士顿 儿童医院 合作
site:tjh.com.cn 美国 医学中心 国际合作
site:vingroup.net Vinmec hợp tác bệnh viện Mỹ
site:gov.br INCA parceria hospital Estados Unidos
site:vidawasiperu.org logros ciudadela salud
site:cedimat.com convenio pediatría hospital
site:paho.org plataforma medicamentos cáncer infantil
site:unibe.edu.do salud boletín pediatría
site:medicasur.com.mx reporte trimestral Mayo Clinic
site:ismett.edu progetto collaborazione ospedale
site:upmc.it inaugura centro oncologia
site:loda.gov.ua дитяча лікарня співпраця
site:conecta.tec.mx alianza hospital Estados Unidos
site:clinicauandes.cl alianza hospital internacional
site:gov.kz сотрудничество клиника США
site:who.int médicaments cancer enfant partenariat""".splitlines()

OUTBOUND = """site:moh.gov.kw العلاج بالخارج الولايات المتحدة نفقات
site:moh.gov.om overseas treatment patients USA
site:moh.gov.bh العلاج بالخارج أمريكا مرضى
site:moph.gov.qa treatment abroad patients United States
site:moh.gov.sa العلاج بالخارج أمريكا تكاليف
site:doh.gov.ae overseas treatment patients United States
site:ramq.gouv.qc.ca soins États-Unis coûts
site:healthcouncil.bm overseas claims United States
site:cinico.ky overseas medical care costs
site:ontario.ca out of country treatment costs United States""".splitlines()

LEADS = ['"international patient" "direct billing" hospital',
         '"clinical affiliation" American hospital overseas',
         '"representative office" hospital international patients',
         '"hospital management" US academic medical center agreement',
         '"proton therapy" overseas referral agreement']


def allocate(sources, rows, end, days=10, leads=None, *, defaults=LEADS):
    plan = dict.fromkeys((s['query'] for s in sources if s['query']), 'publisher')
    plan.update(dict.fromkeys(discovery_plan.watch(rows, end, days), 'rotation'))
    window = f' after:{end-timedelta(days=days)} before:{end+timedelta(days=1)}'
    def add(group, terms):
        for term in terms:
            plan.setdefault(term + window, group)
    add('new host', ['site:' + line for line in HOSTS])
    add('local language', LOCAL)
    add('outbound', OUTBOUND)
    if leads is not None and (not isinstance(leads, list) or len(leads) > 5 or
                              any(not isinstance(q, str) or not q.strip() or len(q)>300
                                  or 'after:' in q or 'before:' in q for q in leads)):
        raise ValueError('Use up to five public lead queries without date limits')
    add('lead', list(dict.fromkeys((leads or []) + defaults))[:5])
    if len(plan) > 450:
        raise ValueError('Mandatory searches exceed 450. Rebalance before proceeding.')
    pairs = sorted({discovery_plan.topic(r, True) for r in rows if r.get('partner') and
                    r['date'] <= end.isoformat()})
    if not pairs:
        raise ValueError('Missing partner inventory')
    start = (end.toordinal() // 7 * 15) % len(pairs)
    used = {q.split(' after:')[0] for q in plan}
    for term in pairs[start:] + pairs[:start]:
        if len(plan) == 450:
            break
        if term not in used:
            add('partner', [term])
    if len(plan) != 450:
        raise ValueError('Insufficient distinct queries')
    return plan


def annotate(result, plan, receipts):
    results = {r['q']: r['status'] for r in receipts}
    result['groups'] = plan
    result['budget'] = dict(planned=Counter(plan.values()), attempted=Counter(plan[q] for q in results),
                            calls=len(receipts), retries=len(receipts)-len(results))
    result['extra_only_urls'] = [url for url, qs in result['unverified'].items()
                                 if all(plan[q] not in ('publisher','rotation') for q in qs)]
    # Only propose equivalents. Language, path case and query values can change meaning.
    aliases = {}
    for url in result['unverified']:
        u = urlsplit(url)
        path = re.sub(r'^/(en|es|ar|fr|pt)/', '/', u.path).rstrip('/').lower()
        if len(path) > 18:
            aliases.setdefault((u.hostname.removeprefix('www.'), path), []).append(url)
    result['compare_links'] = [v for v in aliases.values() if len(v) > 1]
