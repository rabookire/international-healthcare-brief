"""Public newsroom discovery for the private weekly queue. Never changes reader data."""
import csv
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from html.parser import HTMLParser
from http.client import HTTPException
import ipaddress
from pathlib import Path
import re
import socket
from threading import BoundedSemaphore
import time
from urllib.parse import urlencode, urljoin, urlsplit, urldefrag
from urllib.request import build_opener, HTTPRedirectHandler, Request
from urllib.error import HTTPError
from urllib.robotparser import RobotFileParser

if __package__:
    from .listing_changes import parse_feed
else:
    from listing_changes import parse_feed

REGISTRY = Path(__file__).with_name('newsrooms.csv')
AGENT = 'IHBNewsReview'
LIMIT = 25
MAX_READS = 6
PARTNER = ('"Cleveland Clinic" OR "Mayo Clinic" OR "Johns Hopkins" OR "MD Anderson" '
           'OR "Mount Sinai" OR "Boston Children’s" OR "US hospital" OR "American hospital"')
TERMS = {
    'Outcomes': '"treatment abroad" OR "overseas referrals" OR "overseas claims" OR "overseas treatment" OR "out-of-country" OR "overseas care" OR "US referrals"',
    'US': 'international agreement OR collaboration OR overseas OR affiliation OR "representative office"',
    'Partner': PARTNER + ' OR "clinical partnership" OR "academic medical center" OR "US-based" OR "American university"',
    'Payer': '"provider network" OR "direct billing" OR "US hospital" OR "treatment abroad" OR "overseas care"',
    'Ministry': '"United States" hospital OR اتفاقية OR "العلاج بالخارج" OR "العلاج في الخارج"',
    'Embassy': 'healthcare OR hospital OR cancer OR "medical partnership" OR "health agreement"',
}
LATIN = {'Argentina', 'Bolivia', 'Chile', 'Colombia', 'Costa Rica', 'Dominican Republic',
         'Ecuador', 'El Salvador', 'Guatemala', 'Honduras', 'Mexico', 'Nicaragua',
         'Panama', 'Paraguay', 'Peru', 'Spain', 'Uruguay', 'Venezuela'}
MATCH = re.compile(
    r'exhibitor|sponsor|keynote|panel[l]?ist|speakers?\b|booth|appoint(?:s|ed|ing)\b|'
    r'representative|new (?:director|chief|head|vice president)|'
    r'international|global health|partner|affiliat|agreement|collaborat|referral|abroad|overseas|'
    r'memorandum|cross.border|value.based|network|direct billing|health accounts|annual report|'
    r'cooperat|inaugurat|joint venture|альянс|合作|协议|提携|협약|hợp tác|alianza|convenio|'
    r'acuerdo|parceria|acordo|convênio|colabora|exterior|coopération|partenariat|'
    r'الخارج|تعاون|اتفاقية|مذكرة|أمريكا|الولايات المتحدة', re.I)


def registry():
    with REGISTRY.open(encoding='utf-8', newline='') as f:
        return list(csv.DictReader(f))


def queries(target, end, days):
    host = urlsplit(target['url']).hostname.removeprefix('www.')
    start = end - timedelta(days=days)
    stop = end + timedelta(days=1)
    terms = TERMS[target['role']]
    market = target['market']
    if target['role'] == 'Outcomes':
        terms += ' OR "العلاج بالخارج" OR "العلاج في الخارج" OR "نفقات العلاج" OR "patients sent abroad"'
    if market in LATIN:
        terms += ' OR convenio OR alianza OR "tratamiento en el exterior" OR "atención en el extranjero"'
    elif market == 'Brazil':
        terms += ' OR parceria OR acordo OR "tratamento no exterior"'
    elif market == 'China':
        terms += ' OR 国际合作 OR 美国医院'
    elif market == 'Vietnam':
        terms += ' OR "hợp tác"'
    if target['role'] in ('Ministry', 'Payer', 'Embassy'):
        terms += ' OR "overseas referrals" OR "treatment abroad" OR "health expenditure" OR "overseas claims" OR "العلاج بالخارج"'
    return f'site:{host} ({terms}) after:{start} before:{stop}'


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None  # Flag changed origins and redirects for manual verification.


def read(url, redirects=2):
    parsed = urlsplit(url)
    if (parsed.scheme != 'https' or not parsed.hostname or parsed.username is not None
            or parsed.password is not None or parsed.port not in (None, 443)):
        raise ValueError('Invalid public URL')
    for addr in socket.getaddrinfo(parsed.hostname, 443):
        if not ipaddress.ip_address(addr[4][0]).is_global:
            raise ValueError('Nonpublic address')
    request = Request(url, headers={'User-Agent': AGENT + '/1.0 (public editorial review)'})
    try:
        response = build_opener(NoRedirect).open(request, timeout=9)
    except HTTPError as exc:
        # Follow only same-host robots redirects. Listing redirects need a fresh policy check.
        location = exc.headers.get('Location')
        exc.close()
        if redirects and location and exc.code in (301, 302, 303, 307, 308):
            target = urlsplit(urljoin(url, location))
            if (parsed.path.endswith('/robots.txt') and target.path.endswith('/robots.txt')
                    and target.netloc == parsed.netloc and target.scheme == 'https'):
                return read(target.geturl(), redirects - 1)
        raise
    with response:
        content = response.read(3_000_001)
        if len(content) > 3_000_000:
            raise ValueError('Response size limit')
        return content.decode(response.headers.get_content_charset() or 'utf-8', 'replace')


class Anchors(HTMLParser):
    def __init__(self, base):
        super().__init__()
        self.base, self.links, self.href, self.words = base, {}, None, []
        self.feeds, self.listing = [], {}

    def handle_starttag(self, tag, attrs):
        if tag == 'link':
            meta = dict(attrs)
            if meta.get('type') in ('application/rss+xml', 'application/atom+xml') and meta.get('href'):
                self.feeds.append(urljoin(self.base, meta['href']))
        if tag == 'a':
            self.href, self.words = dict(attrs).get('href'), []

    def handle_data(self, data):
        if self.href:
            self.words.append(data)

    def handle_endtag(self, tag):
        if tag != 'a' or not self.href:
            return
        raw, self.href = self.href.strip(), None
        if not raw or raw.startswith('#'):
            return
        link = urldefrag(urljoin(self.base, raw)).url
        u = urlsplit(link)
        title = ' '.join(' '.join(self.words).split())[:220]
        if (u.scheme == 'https' and u.netloc == urlsplit(self.base).netloc and
                len(link) < 500 and title):
            self.listing[link] = title
            if MATCH.search(title + ' ' + u.path):
                self.links[link] = title


def scan_host(batch, fetch=read, sleep=time.sleep, listings=None):
    """Serialize requests on one host and retain a manual task even on failure."""
    origin, urls = batch
    rules = RobotFileParser()
    try:
        try:
            content = fetch(origin + '/robots.txt')
        except HTTPError as e:
            if e.code != 404:
                raise
            content = ''
        rules.parse(content.splitlines())
        delay = max(1, rules.crawl_delay(AGENT) or 0)
        rate = rules.request_rate(AGENT)
        if rate:
            delay = max(delay, rate.seconds / max(1, rate.requests))
        if delay > 10:
            raise ValueError('Long crawl delay')
    except (OSError, ValueError, LookupError, HTTPException, AssertionError) as e:
        return {u: ('Check manually • robots unavailable: ' + str(e)[:90], {}) for u in urls}
    result = {}
    feeds = []
    for u in urls:
        if not rules.can_fetch(AGENT, u):
            result[u] = ('Check manually • robots exclusion', {})
            continue
        try:
            sleep(delay)
            page = Anchors(u)
            page.feed(fetch(u))
            page.close()
            if listings is not None:
                listings[u] = page.listing
                feeds.extend(page.feeds)
            hits = list(page.links.items())
            result[u] = (f'{len(hits)} matching links • check archive and dates', dict(hits[:LIMIT]))
        except (OSError, ValueError, LookupError, HTTPException, AssertionError) as e:
            result[u] = ('Check manually • ' + str(e)[:90], {})
    if listings is not None:
        for url in feeds_or_news(feeds, rules):
            if not url.startswith(origin + '/') or url in urls or not rules.can_fetch(AGENT, url):
                continue
            try:
                sleep(delay)
                listings[url] = parse_feed(fetch(url), origin)
            except (OSError, ValueError, LookupError, HTTPException, AssertionError):
                listings[url] = {}
            break  # At most one supplemental request per origin.
    return result


def feeds_or_news(feeds, rules):
    return feeds + [url for url in (rules.site_maps() or []) if 'news' in url.lower()]


def scan(targets, listings=None):
    groups = {}
    for t in targets:
        u = t['url']
        groups.setdefault('https://' + urlsplit(u).netloc, {})[u] = None

    # Allow other hosts to use a slot while this origin waits between requests.
    # Its robots, listing and optional feed reads stay in one serial worker.
    slots = BoundedSemaphore(MAX_READS)

    def limited_read(url):
        with slots:
            return read(url)

    def collect(batch):
        local = {} if listings is not None else None
        return scan_host(batch, fetch=limited_read, listings=local), local

    results = {}
    with ThreadPoolExecutor(max_workers=2 * MAX_READS) as pool:
        for result, local in pool.map(collect, groups.items()):
            results.update(result)
            if listings is not None:
                listings.update(local)
    return results


def outcome_targets(channels):
    """Manual publisher searches only. The registry alone authorizes network reads."""
    seen = set()
    for c in channels:
        if c['kind'] not in ('Official statistics', 'Financial report'):
            continue
        host = urlsplit(c['url']).hostname.removeprefix('www.')
        if host in ('storage.googleapis.com', 'caymancompass.s3.amazonaws.com', 'transtats.bts.gov'):
            continue
        key = (host, c['market'])
        if key not in seen:
            seen.add(key)
            yield dict(market=c['market'], role='Outcomes', publisher=c['publisher'],
                       url='https://' + host + '/')


def discovery(targets, end, days=10, results=None, known=()):
    """Use the existing review CSV fields. Leave editorial outcomes and check dates blank."""
    seen = set()
    for t in targets:
        url, role = t['url'], t['role']
        state, hits = (results or {}).get(url, ('Manual search', {}))
        context = ['weekly', t['publisher'] if role == 'US' else '', t['market'], t['publisher']]
        query = queries(t, end, days)
        search = 'https://www.google.com/search?' + urlencode({'q': query})
        yield context + [role + ' discovery', state, url, '', '', '', search, '', '', '']
        for link, title in hits.items():
            key = (t['market'], link)
            if key in seen or link in known:
                continue
            seen.add(key)
            yield context + ['Unverified link', title, link, '', '', '',
                             'Verify release date, parties and material change. Compare with prior events.',
                             '', '', '']
