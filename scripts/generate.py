#!/usr/bin/env python3
"""Validate the canonical CSV and reproducibly generate its reader projections."""
from __future__ import annotations
import argparse
import csv
import hashlib
import html
import io
import json
import re
import sys
from collections import Counter
from calendar import monthrange
from datetime import date, timedelta
from pathlib import Path
from urllib.parse import quote, unquote, urlparse

ROOT = Path(__file__).resolve().parents[1]
HEADERS = ['Record ID','Institution','Partner/Counterparty','Country','Region','City','Tactic (primary)','Tactic (secondary)','Status','Announcement date','Operational date','Headline summary','So-what (1–2 lines, labeled analysis)','Source URL','Source type','Source date','Last verified','Change log']
FIELDS = ['id','institution','partner','country','region','city','tactic_primary','tactic_secondary','status','announcement_date','operational_date','headline','analysis','source_url','source_type','source_date','last_verified','change_log']
REGIONS = {'GCC','Americas','Asia Pacific','Europe','Middle East (non-GCC)','Africa'}
STATUSES = {'Announced','In development','Operational','Suspended/restructured','Closed/exited','Unknown'}
TACTICS = {'T1':'Owned/operated facility','T2':'Joint venture','T3':'Management contract','T4':'Consulting/advisory','T5':'Strategic affiliation/partnership','T6':'In-Country Representative','T7':'Telemedicine/remote second opinion','T8':'Education/training','T9':'Inbound patient channel','T10':'Research partnership','T11':'Insurer Partnership'}
TACTICS.update(T6='Representative service', T12='Local clinical services')
TACTIC_ORDER = ['T1','T2','T3','T11','T4','T6','T5','T12','T10','T8','T7','T9']
GCC = {'Saudi Arabia','United Arab Emirates','UAE','Qatar','Kuwait','Oman','Bahrain'}
AMERICAS = {'Canada','Mexico','Argentina','Bolivia','Brazil','Chile','Colombia','Costa Rica','Cuba','Dominica','Dominican Republic','Ecuador','El Salvador','Guatemala','Haiti','Honduras','Jamaica','Nicaragua','Panama','Paraguay','Peru','Suriname','Uruguay','Venezuela','Belize','Guyana','Bahamas','Barbados','Bermuda','Trinidad and Tobago','Grenada','Antigua and Barbuda','Saint Lucia','Saint Kitts and Nevis','Saint Vincent and the Grenadines','Cayman Islands','Aruba','Curaçao','Puerto Rico'}
EUROPE = {'United Kingdom','UK','Ireland','France','Spain','Portugal','Germany','Italy','Austria','Belgium','Netherlands','Switzerland','Sweden','Norway','Denmark','Finland','Iceland','Poland','Czechia','Czech Republic','Slovakia','Hungary','Romania','Bulgaria','Greece','Turkey','Türkiye','Croatia','Slovenia','Serbia','Montenegro','Bosnia and Herzegovina','North Macedonia','Albania','Kosovo','Estonia','Latvia','Lithuania','Ukraine','Belarus','Moldova','Russia','Malta','Cyprus','Luxembourg','Monaco','Andorra','Liechtenstein','San Marino','Vatican City'}
ASIA = {'India','China','Japan','South Korea','North Korea','Korea','Vietnam','Viet Nam','Thailand','Singapore','Malaysia','Indonesia','Philippines','Cambodia','Laos','Myanmar','Brunei','Timor-Leste','Australia','New Zealand','Bangladesh','Pakistan','Sri Lanka','Nepal','Bhutan','Maldives','Afghanistan','Mongolia','Taiwan','Hong Kong','Macau','Kazakhstan','Uzbekistan','Kyrgyzstan','Tajikistan','Turkmenistan','Fiji','Papua New Guinea','Samoa','Tonga','Solomon Islands','Vanuatu','Palau','Micronesia','Marshall Islands','Kiribati','Nauru','Tuvalu'}
OTHER = {'Lebanon','Jordan','Israel','Palestine','Iraq','Iran','Syria','Yemen','Egypt','Morocco','Algeria','Tunisia','Libya','Sudan','South Sudan','Ethiopia','Eritrea','Djibouti','Somalia','Kenya','Tanzania','Uganda','Rwanda','Burundi','Democratic Republic of the Congo','Republic of the Congo','Congo','Gabon','Equatorial Guinea','Cameroon','Nigeria','Niger','Chad','Central African Republic','Ghana','Togo','Benin','Burkina Faso','Mali','Senegal','Mauritania','Guinea','Guinea-Bissau','Liberia','Sierra Leone',"Côte d’Ivoire",'Ivory Coast','Gambia','Cape Verde','Cabo Verde','South Africa','Namibia','Botswana','Zimbabwe','Zambia','Malawi','Mozambique','Angola','Lesotho','Eswatini','Madagascar','Mauritius','Seychelles','Comoros','São Tomé and Príncipe','Armenia','Azerbaijan','Georgia'}
ASIA.add('Hong Kong')
MIDDLE_EAST = {'Lebanon','Jordan','Israel','Palestine','Iraq','Iran','Syria','Yemen'}
CAUCASUS = {'Armenia','Azerbaijan','Georgia'}
MIDDLE_EAST |= CAUCASUS
AMERICAS |= {'Turks and Caicos Islands','British Virgin Islands','Sint Maarten','Bonaire','Saint Martin'}
AFRICA = OTHER-MIDDLE_EAST
COUNTRY_REGIONS = {**dict.fromkeys(GCC,'GCC'),**dict.fromkeys(AMERICAS,'Americas'),**dict.fromkeys(EUROPE,'Europe'),**dict.fromkeys(ASIA,'Asia Pacific'),**dict.fromkeys(MIDDLE_EAST,'Middle East (non-GCC)'),**dict.fromkeys(AFRICA,'Africa')}
LAUNCH_DATE = date(2026,10,20)
BACKFILL_START = date(2025,10,20)
BACKFILL_END = LAUNCH_DATE-timedelta(days=1)
DATE_RE = re.compile(r'^\d{4}-\d{2}-\d{2}$')
MONTH_RE = re.compile(r'^\d{4}-\d{2}$')
ID_RE = re.compile(r'^IHB-\d{4,}$')

class DataError(ValueError):
    pass

# The public evidence file ships with the reader. Check every key and value,
# including fields that are not copied into the tracker.
PRIVATE_MARKER = re.compile(
    r'(?i)(?:linkedin[-_ ]*(?:archive|export|lead|personal|raw|(?:full|post)?[-_ ]*text)|'
    r'(?<![a-z])(?:full|original|raw|copied|post|archive)[-_ ]*(?:post[-_ ]*)?(?:text|body|html|payload|content)|'
    r'(?<![a-z])(?:full|raw|original|copied)[-_ ]*(?:post|archive)\b|'
    r'(?:personal|private)[-_ ]*(?:lead|post|note|profile|message|research)|'
    r'(?<![a-z])(?:api[-_ ]*key|client[-_ ]*secret|(?:access|auth|bearer|refresh)[-_ ]*token|'
    r'(?:secret|private)[-_ ]*key|password|passphrase|secret|token|(?:session[-_ ]*)?cookies?|'
    r"""raw|held[-_ ]*candidates?)\b["']?\s*[:=]|"""
    r'-----BEGIN [A-Z ]*PRIVATE KEY-----)'
)
SOCIAL_LINK = re.compile(
    r"""(?:https?://)?(?:[\w-]+\.)*(?:linkedin\.com|lnkd\.in)\b[^\s<>"'(),\]]*""", re.I
)
COMPANY = re.compile(r'https://(?:www\.)?linkedin\.com/company/([a-z0-9-]+)(?:/home)?/?')
POST = re.compile(r'https://(?:www\.)?linkedin\.com/posts/([a-z0-9-]+)_[\w-]*activity-([0-9]+)(?:-[\w-]+)?/?')

def check_public_text(text, label, approved_links=()):
    """Reject private material without echoing it in a public build log."""
    text = html.unescape(unquote(text)).replace(r'\/', '/')
    if PRIVATE_MARKER.search(text):
        raise DataError(f'{label}: private material or raw archive in public content')
    if 'linkedin.' in text.lower() or 'lnkd.' in text.lower():
        for match in SOCIAL_LINK.finditer(text):
            if match.group().rstrip('.;:') not in approved_links:
                raise DataError(f'{label}: unreviewed LinkedIn link in public content')

def checked_json(text, label):
    def unique(pairs):
        result = dict(pairs)
        if len(result) != len(pairs):
            raise DataError(f'{label}: duplicate JSON field')
        return result
    return json.loads(text, object_pairs_hook=unique)

def read_json(path, fallback):
    return checked_json(path.read_text(encoding='utf-8'), path.name) if path.exists() else fallback

def slug(name):
    return re.sub(r'[^a-z0-9]+','-',name.lower()).strip('-')

def iso(value, label, required=False):
    if not value:
        if required: raise DataError(f'{label}: date is required')
        return
    if not isinstance(value,str) or not DATE_RE.fullmatch(value): raise DataError(f'{label}: use YYYY-MM-DD')
    try: date.fromisoformat(value)
    except ValueError as e: raise DataError(f'{label}: invalid calendar date') from e

def month_bounds(value, label):
    """Return the known month interval without asserting an event day."""
    if not isinstance(value,str) or not MONTH_RE.fullmatch(value):
        raise DataError(f'{label}: use YYYY-MM for a sourced month')
    try:
        year,month = map(int,value.split('-'))
        return date(year,month,1),date(year,month,monthrange(year,month)[1])
    except (ValueError,OverflowError) as e:
        raise DataError(f'{label}: invalid calendar month') from e

def direct_url(value, label, *, official_post=False):
    if not isinstance(value, str) or (not official_post and SOCIAL_LINK.search(value)):
        raise DataError(f'{label}: only reviewed official LinkedIn announcements are permitted')
    u = urlparse(value)
    if u.scheme != 'https' or not u.netloc or u.username or u.password or not u.path.strip('/'):
        raise DataError(f'{label}: expected a direct HTTPS source page, not a homepage')
    if u.netloc.lower() in {'wikipedia.org','www.wikipedia.org','en.wikipedia.org'}:
        raise DataError(f'{label}: prohibited source')

def linkedin_review(record, evidence):
    """Check a human review against the canonical row. No post content is fetched."""
    label = record['id']
    review = evidence.get('linkedin_review')
    fields = {'publisher', 'organization_url', 'official_verified', 'post_url', 'post_date',
              'event_date', 'checked_date', 'paraphrase', 'reviewed', 'supported_status',
              'canonical_id', 'corroboration'}
    if not isinstance(review, dict) or set(review) != fields:
        raise DataError(f'{label}: structured LinkedIn review required')
    permitted = {'linkedin_review', 'seed_kind', 'latest_event_date', 'event_date_month',
                 'verified_status', 'facility_status', 'covered_countries', 'sources',
                 'events', 'source_note', 'scope_note', 'status_note', 'representative_location_note'}
    if set(evidence) - permitted:
        raise DataError(f'{label}: unregistered material alongside LinkedIn review')
    if review['reviewed'] is not True or review['official_verified'] is not True:
        raise DataError(f'{label}: verify the organization and review the factual paraphrase')
    company = COMPANY.fullmatch(str(review['organization_url']))
    post = POST.fullmatch(record['source_url'])
    if not company or not post or company[1] != post[1] or review['post_url'] != record['source_url']:
        raise DataError(f'{label}: direct organization post must match the verified company page')
    for field, limit in [('publisher', 120), ('paraphrase', 320)]:
        value = review[field]
        if (not isinstance(value, str) or not value.strip() or len(value) > limit
                or len(value.splitlines()) != 1 or value != value.strip()
                or re.search(r'[\[\]<>]|https?://', value)):
            raise DataError(f'{label}: short, single-line LinkedIn {field} required')
    if review['canonical_id'] != label or review['paraphrase'] != record['headline']:
        raise DataError(f'{label}: LinkedIn review must match Record ID and headline')
    if (record['status'] != 'Announced' or review['supported_status'] != 'Announced'
            or evidence.get('verified_status', 'Announced') != 'Announced'
            or record['facility_status'] not in {'Planned', 'Unknown', 'Not applicable'}):
        raise DataError(f'{label}: an official post supports only Announced')
    event = record['latest_event_date'] or record['latest_event_month'] or None
    if (not record['source_date'] or review['post_date'] != record['source_date']
            or review['checked_date'] != record['last_verified']
            or record['source_date'] > record['last_verified']
            or record['announcement_date'] > record['source_date']
            or review['event_date'] != event or (event and event > record['source_date'])):
        raise DataError(f'{label}: LinkedIn post, event and review dates must match the dated evidence')
    check = review['corroboration']
    if (not isinstance(check, dict) or set(check) != {'upgrade_checked', 'urls'}
            or check['upgrade_checked'] is not True or not isinstance(check['urls'], list)):
        raise DataError(f'{label}: a search for corroboration and an official release is required')
    for url in check['urls']:
        direct_url(url, f'{label} corroboration')
    return review

def approved_social_links(records):
    return {review[field] for r in records if (review := r.get('linkedin_review'))
            for field in ('organization_url', 'post_url')}

def validate_records(csv_text, institutions, evidence=None, as_of='2026-10-20'):
    if evidence is None:
        evidence = {}
    if not isinstance(evidence, dict) or any(not isinstance(ev, dict) for ev in evidence.values()):
        raise DataError('Evidence must be an object of public records keyed by Record ID')
    iso(as_of,'as_of',True)
    reader = csv.DictReader(io.StringIO(csv_text))
    if reader.fieldnames != HEADERS: raise DataError('CSV headers do not match the documented 18-column schema')
    records, seen, deals = [], set(), set()
    for row_num,row in enumerate(reader,2):
        if None in row: raise DataError(f'CSV row {row_num}: extra cells')
        r = {key:(row[header] or '').strip() for header,key in zip(HEADERS,FIELDS)}
        label = r['id'] or f'row {row_num}'
        if not ID_RE.fullmatch(r['id']): raise DataError(f'{label}: invalid Record ID')
        if r['id'] in seen: raise DataError(f'{label}: duplicate Record ID')
        seen.add(r['id'])
        if not r['institution']: raise DataError(f'{label}: institution is required')
        names = [x.strip() for x in r['institution'].split(';') if x.strip()]
        if len(set(names)) != len(names) or any(x not in institutions for x in names): raise DataError(f'{label}: unregistered tracked institution; add approved US Tier 2 institutions to data/tier2-institutions.json')
        r['institutions'] = names
        if not r['partner'] or not r['headline'] or not r['change_log']: raise DataError(f'{label}: partner, headline and change log are required')
        if r['country'] not in COUNTRY_REGIONS: raise DataError(f'{label}: country requires an explicit region mapping: {r["country"]}')
        if r['region'] != COUNTRY_REGIONS[r['country']]: raise DataError(f'{label}: country/region mismatch')
        if r['status'] not in STATUSES: raise DataError(f'{label}: invalid status')
        if r['tactic_primary'] not in TACTICS: raise DataError(f'{label}: invalid primary tactic')
        secondary = [x.strip() for x in r['tactic_secondary'].split(';') if x.strip()]
        if len(set(secondary)) != len(secondary) or any(x not in TACTICS or x==r['tactic_primary'] for x in secondary): raise DataError(f'{label}: invalid secondary tactics')
        if any(TACTIC_ORDER.index(x) < TACTIC_ORDER.index(r['tactic_primary']) for x in secondary): raise DataError(f'{label}: primary tactic violates the bundled tactic tiebreak order')
        r['tactic_secondary'] = secondary
        for key in ('announcement_date','operational_date','source_date','last_verified'):
            iso(r[key],f'{label} {key}',key=='last_verified')
            if r[key] and r[key] > as_of: raise DataError(f'{label}: future {key}')
        if r['announcement_date'] and r['operational_date'] and r['operational_date'] < r['announcement_date']:
            raise DataError(f'{label}: operational date precedes announcement; document historical renewals as the same original deal')
        if r['status'] in {'Announced','In development'} and r['operational_date']:
            raise DataError(f'{label}: not operational but has an operational date')
        if not r['analysis'].startswith('Analysis: '): raise DataError(f'{label}: so-what must start with Analysis: ')
        official = r['source_type'] == 'Official LinkedIn'
        direct_url(r['source_url'],label,official_post=official)
        if r['source_type'] not in {'Primary','Secondary','Official LinkedIn'}: raise DataError(f'{label}: invalid source type')
        ev = evidence.get(r['id'],{})
        sources = ev.get('sources', [])
        if not isinstance(sources, list) or any(not isinstance(source, dict) for source in sources):
            raise DataError(f'{label}: additional sources must be an array of source objects')
        seed_kind = ev.get('seed_kind','baseline' if r['status']=='Unknown' else 'backfill')
        if seed_kind not in {'baseline','backfill','new'}: raise DataError(f'{label}: invalid seed kind')
        facility_status = ev.get('facility_status','Unknown' if r['tactic_primary']=='T1' else 'Not applicable')
        if facility_status not in {'Open','Planned','Under construction','Closed','Unknown','Not applicable'}:
            raise DataError(f'{label}: invalid facility status')
        if facility_status=='Open' and r['status'] in {'Announced','In development'}:
            raise DataError(f'{label}: announced/developing relationship cannot assert an open facility')
        if r['tactic_primary']=='T1' and r['status']=='Operational' and facility_status in {'Planned','Under construction','Closed'}:
            raise DataError(f'{label}: operating facility conflicts with facility status')
        if not official and 'linkedin_review' in ev:
            raise DataError(f'{label}: mismatched LinkedIn review')
        major = r['tactic_primary'] in {'T1','T2','T3'} or r['status']=='Closed/exited'
        if r['source_type']=='Secondary' and major:
            hosts = {urlparse(s.get('url','')).hostname for s in sources if s.get('type')=='Secondary'}
            hosts.discard(None)
            if len(hosts)<2: raise DataError(f'{label}: major item needs primary or two independent reputable sources')
        event_date = ev.get('latest_event_date') or r['announcement_date']
        event_month = ev.get('event_date_month') or ''
        iso(event_date,f'{label} latest_event_date')
        if event_date and event_date > as_of: raise DataError(f'{label}: future latest event')
        if event_month:
            if event_date: raise DataError(f'{label}: event_date_month requires blank latest_event_date and announcement_date; preserve the sourced precision')
            month_start,month_end = month_bounds(event_month,f'{label} event_date_month')
            if month_start > date.fromisoformat(as_of): raise DataError(f'{label}: future event month')
        if seed_kind=='backfill':
            if event_date:
                inside = BACKFILL_START <= date.fromisoformat(event_date) < LAUNCH_DATE
            elif event_month:
                inside = BACKFILL_START <= month_start and month_end < LAUNCH_DATE
            else:
                raise DataError(f'{label}: backfill needs an announcement date, evidenced latest_event_date or event_date_month')
            if not inside: raise DataError(f'{label}: backfill latest event is outside the 12-month historical backfill window; a known month must fit entirely inside it')
        r['latest_event_date'] = event_date
        r['latest_event_month'] = event_month
        r['event_date_label'] = event_date or (f'{event_month} (day not disclosed)' if event_month else '')
        events = ev.get('events',[])
        if not isinstance(events,list): raise DataError(f'{label}: events must be an array')
        r['events'] = []
        for event in events:
            if not isinstance(event,dict) or not isinstance(event.get('summary'),str) or not event['summary'].strip():
                raise DataError(f'{label}: each historical event needs a sourced summary')
            history_date = event.get('date','')
            if isinstance(history_date,str) and MONTH_RE.fullmatch(history_date):
                history_start,_ = month_bounds(history_date,f'{label} historical event month')
                if history_start > date.fromisoformat(as_of): raise DataError(f'{label}: future historical event month')
            else:
                if not isinstance(history_date,str): raise DataError(f'{label}: historical event date must be ISO day or month')
                iso(history_date,f'{label} historical event date',True)
                if history_date > as_of: raise DataError(f'{label}: future historical event')
            direct_url(event.get('source_url',''),f'{label} historical event')
            item = {'date':history_date,'summary':event['summary'].strip(),'source_url':event['source_url']}
            if 'status' in event:
                if event['status'] not in {'Announced','Signed','Delivered','Listed','Update','Referral','Statistics','In development','Unknown'}:
                    raise DataError(f'{label}: invalid historical event status')
                if official and event['status'] != 'Announced':
                    raise DataError(f'{label}: social evidence can only establish an announcement')
                item['status'] = event['status']
            if 'date_kind' in event:
                if event['date_kind'] not in {'event', 'report'}:
                    raise DataError(f'{label}: invalid historical event date basis')
                item['date_kind'] = event['date_kind']
            if 'tactics' in event:
                tags = event['tactics']
                allowed = [r['tactic_primary'], *secondary]
                if not isinstance(tags, list) or not tags or any(tag not in allowed for tag in tags) or len(set(tags)) != len(tags):
                    raise DataError(f'{label}: event tactics must be a nonempty, unique subset of record tactics')
                item['tactics'] = tags
            r['events'].append(item)
        dedup = (';'.join(sorted(x.casefold() for x in r['institutions'])),) + tuple(r[k].casefold() for k in ('partner','country','tactic_primary'))
        if dedup in deals: raise DataError(f'{label}: potential duplicate deal; update existing record or distinguish the facility/partner')
        deals.add(dedup)
        r['seed_kind']=seed_kind
        covered = ev.get('covered_countries', [])
        if not isinstance(covered, list) or any(not isinstance(c, str) or c not in COUNTRY_REGIONS for c in covered):
            raise DataError(f'{label}: covered_countries must contain explicitly mapped countries')
        if len(set(covered)) != len(covered) or (covered and r['country'] not in covered):
            raise DataError(f'{label}: covered countries must be unique and include the primary country')
        location_note = ev.get('representative_location_note', '')
        if not isinstance(location_note, str): raise DataError(f'{label}: representative location note must be text')
        if covered: r['covered_countries'] = covered
        if location_note: r['representative_location_note'] = location_note
        r['source_note']=ev.get('source_note',ev.get('evidence',''))
        r['scope_note']=ev.get('scope_note','')
        r['verified_status']=ev.get('verified_status','')
        r['facility_status']=facility_status
        r['status_note']=ev.get('status_note','')
        for flag in ('referral','transaction'):
            if flag in ev:
                if type(ev[flag]) is not bool: raise DataError(f'{label}: invalid {flag} flag')
                if ev[flag]: r[flag]=True
        if official:
            review = r['linkedin_review'] = linkedin_review(r, ev)
            r['source_note'] = f"{review['publisher']} announced this on LinkedIn. {r['source_note']}".strip()
        r['sources']=sources
        for source in r['sources']:
            repeated = official and source.get('url') == r['source_url'] and source.get('type') == r['source_type']
            if source.get('type') == 'Official LinkedIn' and not repeated:
                raise DataError(f'{label}: only the reviewed LinkedIn post may be listed as a social source')
            direct_url(source.get('url',''),f'{label} additional source',official_post=repeated)
        records.append(r)
    if set(evidence) - seen:
        raise DataError('Unmatched evidence in public inventory')
    approved = approved_social_links(records)
    check_public_text(csv_text, 'tracker.csv', approved)
    check_public_text(json.dumps(evidence, ensure_ascii=False), 'evidence.json', approved)
    return sorted(records,key=lambda r:int(r['id'].split('-')[1]))

def md(value):
    return str(value).replace('|','\\|').replace('\n','<br>')

def source_link(r):
    review = r.get('linkedin_review')
    label = f"{md(review['publisher'])} on LinkedIn" if review else 'Source'
    return f'[{label}]({r["source_url"]})'

def footprint_table(records):
    lines=['| Record | Institution | Country | Region | Activity | Lifecycle | Source |','| --- | --- | --- | --- | --- | --- | --- |']
    for r in records:
        lines.append(f'| {r["id"]} | {md(r["institution"])} | {md(r["country"])} | {r["region"]} | {r["tactic_primary"]} {TACTICS[r["tactic_primary"]]} | {r["status"]} | {source_link(r)} |')
    return '\n'.join(lines) if records else 'No records yet meet the public sourcing standard for this inventory. This does not establish that the institution has no international activity.'

def generate_profile(institution, records, coverage, as_of):
    active=[r for r in records if r['status'] not in {'Closed/exited','Suspended/restructured'}]
    verified=max((r['last_verified'] for r in records),default='Not yet verified')
    lines=[f'# {institution}','',f'Last verified: {verified}. Inventory as of {as_of}.','',
           f'[Interactive profile](./index.html?institution={quote(institution)}) · [Map slice](../map/?institution={quote(institution)}) · [All institutions](../institutions/)','',
           'Independent publication. Public sources only. Analysis is labeled. Not investment or business advice.','',
            '## Activity inventory','', 'Initial-inventory history is separate from lifecycle. Unknown means current status has not been established. Advisory activity can be active while its associated facility remains planned. Read the source-scope notes below. Suspended and exited arrangements remain in the historical timeline.','',footprint_table(active),'',
           '## Chronological timeline','']
    if records:
        for r in sorted(records,key=lambda x:(x['latest_event_date'] or x.get('latest_event_month','') or x['announcement_date'] or x['operational_date'] or '0000',x['id']),reverse=True):
            when=r.get('event_date_label','') or r['latest_event_date'] or r['announcement_date'] or r['operational_date'] or 'Date not disclosed'
            lines += [f'### {when} — {r["headline"]}','',f'{r["id"]} · {r["country"]} · {r["status"]} · {r["tactic_primary"]} {TACTICS[r["tactic_primary"]]}','',r['analysis'],'',f'{source_link(r)} ({r["source_type"]}; source date: {r["source_date"] or "Not displayed"}; verified {r["last_verified"]}).','',f'Change log: {r["change_log"]}','']
            if r['scope_note']: lines += [f'Source scope: {r["scope_note"]}','']
    else: lines += ['No sourced records published yet.','']
    lines += ['## Coverage notes','',str(coverage.get('scope_checked','Initial research coverage is not yet documented.')),'',str(coverage.get('backfill_status','12-month historical backfill verification pending.')),'']
    unresolved=coverage.get('unresolved',[])
    if isinstance(unresolved,str): unresolved=[unresolved] if unresolved else []
    if unresolved: lines += ['Open sourcing gaps:','']+['- '+str(x) for x in unresolved]+['']
    return '\n'.join(lines).rstrip()+'\n'

def load_editions(root, records):
    by_id={r['id']:r for r in records}
    editions=[]
    for p in sorted((root/'briefs').glob('????-??-??.md'),reverse=True):
        iso(p.stem,p.name,True)
        side=p.with_suffix('.json')
        if not side.exists(): raise DataError(f'{p.name}: same-name JSON metadata is required for a filterable, auditable archive')
        meta=read_json(side,{})
        if meta.get('date')!=p.stem or not meta.get('headline'): raise DataError(f'{p.name}: metadata date/headline mismatch')
        body=p.read_text(encoding='utf-8')
        if '## Tracker changes' not in body: raise DataError(f'{p.name}: missing Tracker changes section')
        if '## Market Signals' not in body: raise DataError(f'{p.name}: missing Market Signals section')
        factual_weekly = meta.get('format') == 'weekly_facts'
        if date.fromisoformat(p.stem).weekday()==4 and not factual_weekly and not meta.get('weekly_synthesis'):
            raise DataError(f'{p.name}: legacy Friday edition requires a weekly synthesis')
        items=meta.get('items',[])
        if not items: raise DataError(f'{p.name}: empty editions must not be published')
        if factual_weekly and len(items) > 10:
            raise DataError(f'{p.name}: weekly brief has more than ten headlines')
        ids=[]
        for item in items:
            rid=item.get('record_id')
            if rid:
                if rid not in by_id or rid not in body: raise DataError(f'{p.name}: unknown or unlisted Record ID {rid}')
                rr=by_id[rid]
                for k in ('country','region'):
                    if item.get(k,rr[k])!=rr[k]: raise DataError(f'{p.name}: {rid} {k} differs from tracker')
                    item[k]=rr[k]
                item['institution']=rr['institution']
                item['institutions']=rr['institutions']
                item['tactic']=rr['tactic_primary']
                ids.append(rid)
            elif item.get('section') not in ({'market_signal', 'event'} if factual_weekly else {'market_signal'}):
                raise DataError(f'{p.name}: institution item needs a Record ID')
            if factual_weekly:
                if item.get('analysis') or not item.get('headline') or not item.get('summary'):
                    raise DataError(f'{p.name}: weekly items need a headline and facts without a separate analysis block')
            else:
                if len(item.get('summary',[])) not in {3,4,5}: raise DataError(f'{p.name}: item summary needs 3–5 sentence entries')
                if len(item.get('analysis',[]))!=2: raise DataError(f'{p.name}: analysis needs exactly two lines')
            if not item.get('source_urls'): raise DataError(f'{p.name}: item needs a source')
            for u in item['source_urls']:
                reviewed = rid and by_id[rid]['source_type']=='Official LinkedIn' and by_id[rid]['source_url']==u
                direct_url(u,p.name,official_post=bool(reviewed))
        editions.append({**meta,'url':f'briefs/{p.name}','record_ids':sorted(set(ids)),'institutions':sorted({n for x in items for n in x.get('institutions',[x.get('institution','')])}-{''}),'countries':sorted({x.get('country','') for x in items}-{''}),'regions':sorted({x.get('region','') for x in items}-{''}),'tactics':sorted({x.get('tactic','') for x in items}-{''}),'markdown':body})
    return editions

def build(root=ROOT,as_of='2026-10-20'):
    institutions=read_json(root/'data/institutions.json',[])
    if len(institutions)!=19 or len(set(institutions))!=19 or 'Dana-Farber Cancer Institute' not in institutions: raise DataError('Tier 1 must contain 19 unique names including Dana-Farber Cancer Institute')
    raw=(root/'data/tracker.csv').read_text(encoding='utf-8-sig')
    evidence=read_json(root/'data/evidence.json',{})
    records=validate_records(raw,institutions+read_json(root/'data/tier2-institutions.json',[]),evidence,as_of)
    coverage_list=read_json(root/'data/coverage.json',[])
    coverage={x['institution']:x for x in coverage_list}
    editions=load_editions(root,records)
    counts={'records':len(records),'baseline':sum(r['seed_kind']=='baseline' for r in records),'backfill':sum(r['seed_kind']=='backfill' for r in records),'new':sum(r['seed_kind']=='new' for r in records),'countries':len({c for r in records for c in [r['country']]+r.get('covered_countries',[])}),'tier_1_institutions':len(institutions),'institutions_with_records':len({n for r in records for n in r['institutions']})}
    release=read_json(root/'data/release.json',{})
    payload={'generated_as_of':as_of,'reader_version':release.get('reader_version',''),'schema_version':2,'launch_date':LAUNCH_DATE.isoformat(),'backfill_start':BACKFILL_START.isoformat(),'backfill_end':BACKFILL_END.isoformat(),'source':'data/tracker.csv','source_sha256':hashlib.sha256(raw.encode()).hexdigest(),'counts':counts,'tactics':TACTICS,'statuses':sorted(STATUSES),'regions':['GCC','Americas','Asia Pacific','Europe','Middle East (non-GCC)','Africa'],'records':records}
    outputs={root/'data/tracker.json':json.dumps(payload,ensure_ascii=False,indent=2)+'\n',root/'data/briefs.json':json.dumps({'editions':editions},ensure_ascii=False,indent=2)+'\n'}
    outputs[root/'data/tracker.md']='# Activity tracker\n\n[Sortable, filterable tracker](./index.html) · [Interactive map](../map/) · [Canonical CSV](./tracker.csv)\n\n'+f'{len(records)} sourced records. Generated from tracker.csv; inventory as of {as_of}. Unknown is not an absence of activity.\n\n'+footprint_table(records)+'\n\nAnalysis is labeled in each record. The reader’s filtered export also includes evidence scope, additional sources, month-only dates and inventory metadata.\n'
    for institution in institutions+read_json(root/'data/tier2-institutions.json',[]):
        outputs[root/'institutions'/f'{slug(institution)}.md']=generate_profile(institution,[r for r in records if institution in r['institutions']],coverage.get(institution,{}),as_of)
    index=['# Brief archive','','[Search and filter editions](./index.html) · [Tracker](../data/) · [Map](../map/)','']
    if editions:
        index += ['| Date | Headline | Institutions | Records |','| --- | --- | --- | --- |']
        for e in editions: index.append(f'| [{e["date"]}](./{e["date"]}.md) | {md(e["headline"])} | {md(", ".join(e["institutions"]))} | {", ".join(e["record_ids"])} |')
    else: index += ['No editions published yet. Historical seeding populates the tracker, not backdated briefs. An edition is published only after a completed editorial scan finds material news in its coverage window.']
    outputs[root/'briefs/INDEX.md']='\n'.join(index)+'\n'
    report=['# Seed report','',f'Inventory date: {as_of}. Historical backfill window: {BACKFILL_START.isoformat()} through {BACKFILL_END.isoformat()} inclusive (12 months before launch).','',f'**{counts["baseline"]} baseline records · {counts["backfill"]} backfill records · {counts["records"]} total records · {counts["countries"]} countries · 19 Tier 1 institutions.**','',
            'This is an initial verified public-source inventory. Coverage gaps below remain open; missing records are not evidence that an institution has no international footprint. A research pass is not a certification that every historical deal or every event in the backfill window has been found.','',
            '| Institution | Baseline | Backfill | Other/new | Coverage and open gaps |','| --- | ---: | ---: | ---: | --- |']
    for name in institutions:
        rr=[r for r in records if name in r['institutions']]
        c=Counter(r['seed_kind'] for r in rr)
        info=coverage.get(name,{})
        unresolved=info.get('unresolved',[])
        if isinstance(unresolved,str): unresolved=[unresolved] if unresolved else []
        note=' '.join([str(info.get('scope_checked','Research coverage not documented.')),str(info.get('backfill_status','12-month historical scan not documented.'))]+[str(x) for x in unresolved])
        report.append(f'| [{name}](institutions/{slug(name)}.md) | {c["baseline"]} | {c["backfill"]} | {c["new"]} | {md(note)} |')
    report += ['','## Source limitations','','- Undated official pages retain a blank source date; last verified is the date checked, not the publication date.','- Initial-inventory history is independent of lifecycle. Unknown status must never be read as inactive. Active advisory work does not establish that its associated facility is open.','- Historical candidate events that cannot meet the sourcing standard remain excluded or on hold.','- Initial inventory and dated activity can be filtered independently. Neither is a measure of economic scale.','- Historical records retain original announcement dates. Updates to older relationships carry an evidenced latest-event date and never create duplicate records or backdated editions.','', '## Reproduce counts','','Run `python3 scripts/generate.py --check` to verify that all committed projections match the CSV. Source admissibility and factual entailment still require editorial review; structural validation does not establish them.','']
    outputs[root/'SEED-REPORT.md']='\n'.join(report)
    approved = approved_social_links(records)
    for path, content in outputs.items():
        check_public_text(content, path.name, approved)
    return outputs,counts

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check',action='store_true',help='Fail if generated outputs differ; do not write')
    parser.add_argument('--as-of',default=read_json(ROOT/'data/release.json',{}).get('as_of','2026-10-20'),help='Editorial inventory date, YYYY-MM-DD (explicit and reproducible)')
    args=parser.parse_args()
    try: outputs,counts=build(as_of=args.as_of)
    except (DataError,FileNotFoundError,json.JSONDecodeError) as e:
        print(f'Validation failed: {e}',file=sys.stderr); return 1
    stale=[]
    for path,content in outputs.items():
        if not path.exists() or path.read_text(encoding='utf-8')!=content:
            stale.append(str(path.relative_to(ROOT)))
            if not args.check:
                path.parent.mkdir(parents=True,exist_ok=True);path.write_text(content,encoding='utf-8')
    if args.check and stale:
        print('Stale generated outputs: '+', '.join(stale),file=sys.stderr);return 1
    print(('Verified' if args.check else 'Generated')+f' {len(outputs)} projections; '+json.dumps(counts))
    return 0

if __name__=='__main__':
    raise SystemExit(main())
