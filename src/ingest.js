// Receives events from the tracker, counts visitors without cookies.

const TIME_ZONE = 'Europe/Berlin'

const BOT_RE =
  /bot|crawl|spider|slurp|facebookexternalhit|headless|lighthouse|pagespeed|preview|monitor|curl|wget|python-requests|axios|go-http|java\/|httpclient|scrapy|phantom|selenium|puppeteer|playwright/i

const SOURCES = [
  [/(^|\.)google\./, 'Google'],
  [/(^|\.)bing\.com$/, 'Bing'],
  [/(^|\.)duckduckgo\.com$/, 'DuckDuckGo'],
  [/(^|\.)ecosia\.org$/, 'Ecosia'],
  [/(^|\.)yahoo\./, 'Yahoo'],
  [/(^|\.)qwant\.com$/, 'Qwant'],
  [/(^|\.)(facebook\.com|fb\.com|l\.facebook\.com|m\.facebook\.com)$/, 'Facebook'],
  [/(^|\.)instagram\.com$/, 'Instagram'],
  [/(^|\.)(linkedin\.com|lnkd\.in)$/, 'LinkedIn'],
  [/(^|\.)(t\.co|twitter\.com|x\.com)$/, 'X'],
  [/(^|\.)youtube\.com$/, 'YouTube'],
  [/(^|\.)tiktok\.com$/, 'TikTok'],
  [/(^|\.)pinterest\./, 'Pinterest'],
  [/(^|\.)(chatgpt\.com|chat\.openai\.com)$/, 'ChatGPT'],
  [/(^|\.)perplexity\.ai$/, 'Perplexity'],
  [/(^|\.)claude\.ai$/, 'Claude'],
  [/(^|\.)gemini\.google\.com$/, 'Gemini'],
  [/(^|\.)copilot\.microsoft\.com$/, 'Copilot'],
  [/(^|\.)(myhammer\.de|my-hammer\.de)$/, 'MyHammer'],
  [/(^|\.)gelbeseiten\.de$/, 'Gelbe Seiten'],
  [/(^|\.)11880\.com$/, '11880'],
  [/(^|\.)(wa\.me|whatsapp\.com)$/, 'WhatsApp']
]

const MAX_BODY = 24576
const MAX_EVENTS_PER_VISITOR_MINUTE = 120
const MAX_EVENTS_PER_SITE_MINUTE = 1000

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type'
}

export function localParts(ts) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: TIME_ZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      hourCycle: 'h23'
    })
      .formatToParts(new Date(ts))
      .map((p) => [p.type, p.value])
  )
  return { date: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour) }
}

export function sourceFromReferrer(referrer, pageHost) {
  if (!referrer) return null
  let host
  try {
    host = new URL(referrer).hostname.toLowerCase()
  } catch {
    return null
  }
  if (!host || host === pageHost || host.replace(/^www\./, '') === pageHost.replace(/^www\./, '')) return null
  for (const [re, name] of SOURCES) if (re.test(host)) return name
  return host.replace(/^www\./, '')
}

export function deviceFromWidth(width) {
  const w = Number(width) || 0
  if (!w) return '(unknown)'
  if (w < 576) return 'Mobile'
  if (w < 992) return 'Tablet'
  if (w < 1440) return 'Laptop'
  return 'Desktop'
}

export function parseUserAgent(ua) {
  const browser =
    (/Edg(e|A|iOS)?\//.test(ua) && 'Edge') ||
    (/OPR\/|Opera/.test(ua) && 'Opera') ||
    (/SamsungBrowser/.test(ua) && 'Samsung Internet') ||
    (/Firefox|FxiOS/.test(ua) && 'Firefox') ||
    (/CriOS|Chrome\//.test(ua) && 'Chrome') ||
    (/Safari\//.test(ua) && 'Safari') ||
    '(other)'
  const os =
    (/Windows/.test(ua) && 'Windows') ||
    (/iPhone|iPad|iPod/.test(ua) && 'iOS') ||
    (/Android/.test(ua) && 'Android') ||
    (/Mac OS X|Macintosh/.test(ua) && 'macOS') ||
    (/CrOS/.test(ua) && 'ChromeOS') ||
    (/Linux/.test(ua) && 'Linux') ||
    '(other)'
  return { browser, os }
}

async function sha256Hex(input) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input))
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

async function dailySalt(db, day) {
  let row = await db.prepare('SELECT salt FROM salts WHERE day = ?').bind(day).first()
  if (!row) {
    const salt = crypto.randomUUID() + crypto.randomUUID()
    await db.batch([
      db.prepare('INSERT OR IGNORE INTO salts (day, salt) VALUES (?, ?)').bind(day, salt),
      db.prepare('DELETE FROM salts WHERE day < ?').bind(day)
    ])
    row = await db.prepare('SELECT salt FROM salts WHERE day = ?').bind(day).first()
  }
  return row.salt
}

function clean(value, max = 200) {
  if (value === null || value === undefined) return null
  const s = String(value).trim()
  return s ? s.slice(0, max) : null
}

let sitesCache = { at: 0, sites: new Map(), byHost: new Map() }

async function loadSites(db) {
  if (Date.now() - sitesCache.at < 60_000) return sitesCache
  const { results } = await db.prepare('SELECT domain, hostnames FROM sites').all()
  const sites = new Map(results.map((s) => [s.domain, s.hostnames.split(',').map((h) => h.trim().toLowerCase())]))
  // every hostname belongs to exactly one site, so a page can also be matched by where it runs
  const byHost = new Map()
  for (const [domain, hosts] of sites) for (const h of hosts) if (h && !byHost.has(h)) byHost.set(h, domain)
  sitesCache = { at: Date.now(), sites, byHost }
  return sitesCache
}

export async function handleEvent(request, env) {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders })
  if (request.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: corsHeaders })

  const accepted = () => new Response('ok', { status: 202, headers: corsHeaders })

  const ua = request.headers.get('User-Agent') || ''
  if (!ua || BOT_RE.test(ua)) return accepted()

  // events are tiny; anything big is not from our tracker
  if (Number(request.headers.get('Content-Length') || 0) > MAX_BODY) return new Response('Too large', { status: 413, headers: corsHeaders })
  let payload
  try {
    const text = await request.text()
    if (text.length > MAX_BODY) return new Response('Too large', { status: 413, headers: corsHeaders })
    payload = JSON.parse(text)
  } catch {
    return new Response('Bad request', { status: 400, headers: corsHeaders })
  }
  if (!payload || typeof payload !== 'object') return new Response('Bad request', { status: 400, headers: corsHeaders })

  let url
  try {
    url = new URL(payload.u)
  } catch {
    return new Response('Bad request', { status: 400, headers: corsHeaders })
  }

  const hostname = url.hostname.toLowerCase()
  const known = await loadSites(env.DB)
  // The snippet names its site (data-domain). When a site moves to a new domain the old name can stay
  // in the snippet: an unknown name is then resolved through the page's hostname instead.
  let site = clean(payload.d, 100)
  if (!known.sites.has(site) && known.byHost.has(hostname)) site = known.byHost.get(hostname)
  const allowedHosts = known.sites.get(site)
  // Unknown sites and foreign hostnames (e.g. a site builder's editor preview) are dropped.
  if (!allowedHosts || !allowedHosts.includes(hostname)) return accepted()
  // a browser always names the page that sent the beacon; it has to be one of the site's own hosts
  const origin = request.headers.get('Origin')
  if (origin && origin !== 'null') {
    let originHost = ''
    try {
      originHost = new URL(origin).hostname.toLowerCase()
    } catch {}
    if (!allowedHosts.includes(originHost)) return accepted()
  }
  const ipForLimit = request.headers.get('CF-Connecting-IP') || ''
  // a real visitor sends a handful of events a minute; floods are dropped quietly
  if (env.EVENTS_RATE) {
    const { success } = await env.EVENTS_RATE.limit({ key: site + '|' + ipForLimit })
    if (!success) return accepted()
  }
  if (env.EVENTS_SITE_RATE) {
    const { success } = await env.EVENTS_SITE_RATE.limit({ key: site })
    if (!success) return accepted()
  }

  const name = clean(payload.n, 80) || 'pageview'
  const now = Date.now()
  const { date, hour } = localParts(now)
  const ip = request.headers.get('CF-Connecting-IP') || ''
  const salt = await dailySalt(env.DB, date)
  const visitorId = (await sha256Hex(`${salt}|${site}|${ip}|${ua}`)).slice(0, 20)
  // the rate limiter above is only approximate (it counts per server), so the database has the final word
  const recent = await env.DB.prepare(
    'SELECT COUNT(*) AS site_n, SUM(visitor_id = ?) AS visitor_n FROM events WHERE site = ? AND ts > ?'
  )
    .bind(visitorId, site, now - 60000)
    .first()
  if (recent && (recent.visitor_n >= MAX_EVENTS_PER_VISITOR_MINUTE || recent.site_n >= MAX_EVENTS_PER_SITE_MINUTE)) return accepted()

  const page = (url.pathname || '/').slice(0, 300)
  const params = url.searchParams
  // only where someone came from, never the full address (query strings can carry tokens or personal data)
  const referrer = shortReferrer(payload.r)
  const refSource = sourceFromReferrer(referrer, hostname)
  const utm = {
    source: clean(params.get('utm_source'), 100),
    medium: clean(params.get('utm_medium'), 100),
    campaign: clean(params.get('utm_campaign'), 150),
    content: clean(params.get('utm_content'), 150),
    term: clean(params.get('utm_term'), 150)
  }
  if (!utm.source && (params.has('gclid') || params.has('gbraid') || params.has('wbraid'))) {
    utm.source = 'google'
    utm.medium = utm.medium || 'cpc'
  }
  if (!utm.source && params.has('fbclid')) utm.source = 'facebook'
  // Google adds the campaign ID on its own; it matches ads_spend.campaign_id.
  if (!utm.campaign && params.get('gad_campaignid')) utm.campaign = clean(params.get('gad_campaignid'), 30)
  const isAdClick = utm.medium && /^(cpc|ppc|paid|paidsearch|paid_search|display|paid_social)$/i.test(utm.medium)
  const isProfile = /^(gbp|gmb|google_business|googlebusiness|google-business)$/i.test(utm.source || '') || /^(gbp|gmb)$/i.test(utm.campaign || '')
  const source =
    (isProfile && 'Google Business Profile') ||
    (utm.source && (isAdClick && /google/i.test(utm.source) ? 'Google Ads' : capitalizeSource(utm.source))) ||
    refSource ||
    'Direct / None'

  const cf = request.cf || {}
  const { browser, os } = parseUserAgent(ua)
  const device = deviceFromWidth(payload.w)
  const isPageview = name === 'pageview'

  const props = sanitizeProps(payload.p)
  const label = props ? clean(props.label, 100) : null
  const propsJson = props ? JSON.stringify(props) : null

  const db = env.DB

  // heatmap batches go to their own tables and are not counted as events
  if (name === 'Heat') {
    const w = Number(payload.w) || 0
    const device = w < 576 ? 'mobile' : w < 992 ? 'tablet' : 'desktop'
    const p = props || {}
    const ph = Math.min(Math.max(Math.round(Number(p.ph) || 0), 0), 100000)
    const heatRows = []
    for (const c of Array.isArray(p.hc) ? p.hc : []) {
      const [x, y, sec, target, path, ax, ay, sa] = c.split('|')
      const xi = Math.round(Number(x))
      const yi = Math.round(Number(y))
      if (!Number.isFinite(xi) || !Number.isFinite(yi) || xi < 0 || xi > 1000 || yi < 0 || yi > 100000) continue
      const anchor = path && /^(#[A-Za-z][\w-]{0,40}|body)(>[a-z0-9-]+:\d{1,4})*$/.test(path) ? path.slice(0, 220) : null
      const axi = anchor && ax !== '' && Number.isFinite(Number(ax)) ? Math.min(Math.max(Math.round(Number(ax)), 0), 1000) : null
      const ayi = anchor && ay !== '' && Number.isFinite(Number(ay)) ? Math.min(Math.max(Math.round(Number(ay)), 0), 1000) : null
      const sai = sa && /^-?\d{1,3}:\d{1,4}$/.test(sa) ? sa : null
      heatRows.push(
        db
          .prepare('INSERT INTO heat_clicks (site, page, device, date, x, y, ph, target, section, anchor, ax, ay, sa) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
          .bind(site, page, device, date, xi, yi, ph, clean(target, 80), clean(sec, 60), anchor, axi, ayi, sai)
      )
    }
    const sections = (Array.isArray(p.sg) ? p.sg : [])
      .map((g) => g.split('|'))
      .filter((g) => /^[a-z][a-z0-9-]{1,40}$/.test(g[0]) && Number.isFinite(Number(g[1])) && Number.isFinite(Number(g[2])))
      .map((g) => [g[0], Math.round(Number(g[1])), Math.round(Number(g[2]))])
    if (ph) {
      heatRows.push(
        db
          .prepare(
            'INSERT INTO page_geo (site, page, device, ph, vh, vw, sections, updated_ts) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ' +
              'ON CONFLICT(site, page, device) DO UPDATE SET ph = excluded.ph, vh = excluded.vh, vw = excluded.vw, sections = excluded.sections, updated_ts = excluded.updated_ts'
          )
          .bind(site, page, device, ph, Math.round(Number(p.vh) || 0), Math.round(Number(p.vw) || 0), JSON.stringify(sections), now)
      )
    }
    if (heatRows.length) await db.batch(heatRows)
    return accepted()
  }

  // A report on how long the visitor was away after a contact click. It is not stored as an event of
  // its own: it marks the click. A tap that was cancelled at once (back within seconds, or the phone or
  // chat app never opened) becomes "... tap" and no longer counts as an enquiry anywhere.
  if (name === 'Contact check') {
    const p = props || {}
    const of = CONTACT_CHECK[p.of] ? p.of : null
    const cid = typeof p.cid === 'string' && /^[a-z0-9]{8}$/.test(p.cid) ? p.cid : null
    const away = Math.min(Math.max(Math.round(Number(p.away) || 0), 0), 3600)
    const hid = Number(p.hid) === 1
    if (!of || !cid) return accepted()
    const click = await db
      .prepare("SELECT id, device FROM events WHERE site = ? AND visitor_id = ? AND name IN (?, ?) AND ts > ? AND json_extract(props, '$.cid') = ? LIMIT 1")
      .bind(site, visitorId, of, CONTACT_CHECK[of].tap, now - 2 * 3600 * 1000, cid)
      .first()
    if (!click) return accepted()
    const rule = CONTACT_CHECK[of]
    const handheld = click.device === 'Mobile' || click.device === 'Tablet'
    // on a computer a phone number is often dialled by hand, so there a short stay proves nothing
    const cancelled = (handheld || (rule.desktop && hid)) && away < rule.min
    await db
      .prepare("UPDATE events SET name = ?, props = json_set(COALESCE(props, '{}'), '$.away', ?, '$.hid', ?) WHERE id = ?")
      .bind(cancelled ? rule.tap : of, away, hid ? 1 : 0, click.id)
      .run()
    return accepted()
  }

  // One visit per visitor and day. The visitor id already changes every day (daily salt), and a
  // fixed id means events that arrive at the same moment can never open two separate visits.
  const sessionId = `${visitorId}-${date}`
  const existing = await db
    .prepare('SELECT source, referrer, utm_source, utm_medium, utm_campaign, utm_content, utm_term FROM sessions WHERE id = ?')
    .bind(sessionId)
    .first()
  // later events keep the attribution of the visit they belong to
  const attrs = existing || {
    source,
    referrer: refSource ? referrer : null,
    utm_source: utm.source,
    utm_medium: utm.medium,
    utm_campaign: utm.campaign,
    utm_content: utm.content,
    utm_term: utm.term
  }
  const statements = [
    db
      .prepare(
        'INSERT INTO sessions (id, site, visitor_id, start_ts, last_ts, date, entry_page, exit_page, pageviews, events, ' +
          'source, referrer, utm_source, utm_medium, utm_campaign, utm_content, utm_term) ' +
          'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?) ' +
          'ON CONFLICT(id) DO UPDATE SET last_ts = excluded.last_ts, events = events + 1, pageviews = pageviews + excluded.pageviews, ' +
          'exit_page = CASE WHEN excluded.pageviews > 0 THEN excluded.exit_page ELSE exit_page END'
      )
      .bind(
        sessionId,
        site,
        visitorId,
        now,
        now,
        date,
        page,
        page,
        isPageview ? 1 : 0,
        attrs.source,
        attrs.referrer,
        attrs.utm_source,
        attrs.utm_medium,
        attrs.utm_campaign,
        attrs.utm_content,
        attrs.utm_term
      )
  ]

  statements.push(
    db
      .prepare(
        'INSERT INTO events (site, ts, date, hour, name, page, hostname, visitor_id, session_id, source, referrer, utm_source, utm_medium, utm_campaign, utm_content, utm_term, country, region, city, device, browser, os, label, props) ' +
          'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
      )
      .bind(
        site,
        now,
        date,
        hour,
        name,
        page,
        hostname,
        visitorId,
        sessionId,
        attrs.source,
        attrs.referrer,
        attrs.utm_source,
        attrs.utm_medium,
        attrs.utm_campaign,
        attrs.utm_content,
        attrs.utm_term,
        clean(cf.country, 2),
        clean(cf.region, 100),
        clean(cf.city, 100),
        device,
        browser,
        os,
        label,
        propsJson
      )
  )

  for (const [id, heading] of sectionHeadings(payload.p)) {
    statements.push(
      db
        .prepare(
          'INSERT INTO section_names (site, id, name, updated_ts) VALUES (?, ?, ?, ?) ' +
            'ON CONFLICT(site, id) DO UPDATE SET name = excluded.name, updated_ts = excluded.updated_ts WHERE name != excluded.name'
        )
        .bind(site, id, heading, now)
    )
  }

  await db.batch(statements)
  return accepted()
}

function shortReferrer(raw) {
  const r = clean(raw, 500)
  if (!r) return null
  try {
    const u = new URL(r)
    return (u.origin + u.pathname).slice(0, 300)
  } catch {
    return null
  }
}

function capitalizeSource(source) {
  const s = source.toLowerCase()
  const known = { google: 'Google', facebook: 'Facebook', instagram: 'Instagram', linkedin: 'LinkedIn', bing: 'Bing', newsletter: 'Newsletter' }
  return known[s] || source
}

// Event properties are kept small and flat: strings, numbers, a list of strings (sections seen)
// and one level of string choices (form answers).
// list props: max entries and max length per entry
// Contact clicks the tracker follows up: seconds away below which a tap counts as cancelled, the name
// a cancelled tap gets, and whether a short stay also counts on a computer (WhatsApp opens a new tab).
const CONTACT_CHECK = {
  'Phone click': { min: 10, tap: 'Phone tap', desktop: false },
  'WhatsApp click': { min: 8, tap: 'WhatsApp tap', desktop: true },
  'Email click': { min: 8, tap: 'Email tap', desktop: false }
}
const LIST_PROPS = { sec: [40, 60], fs: [20, 60], err: [20, 60], hc: [40, 300], sg: [40, 60], fd: [20, 70] }

// Section id -> visible heading, as sent with engagement events.
export function sectionHeadings(raw) {
  const sn = raw && typeof raw === 'object' ? raw.sn : null
  if (!sn || typeof sn !== 'object' || Array.isArray(sn)) return []
  return Object.entries(sn)
    .slice(0, 40)
    .filter(([id, name]) => /^[a-z][a-z0-9-]{1,40}$/.test(id) && typeof name === 'string' && name.trim())
    .map(([id, name]) => [id, name.replace(/\s+/g, ' ').trim().slice(0, 60)])
}

export function sanitizeProps(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const out = {}
  let keys = 0
  for (const [k, v] of Object.entries(raw)) {
    if (keys >= 12) break
    const key = String(k).slice(0, 40)
    // lists: sections seen, form fields touched in order, form fields that showed an error
    if (key === 'sn') continue // section headings go to their own table
    if (LIST_PROPS[key]) {
      if (!Array.isArray(v)) continue
      out[key] = v.filter((x) => typeof x === 'string').slice(0, LIST_PROPS[key][0]).map((x) => x.slice(0, LIST_PROPS[key][1]))
    } else if (typeof v === 'string') out[key] = v.slice(0, 200)
    else if (typeof v === 'number' && Number.isFinite(v)) out[key] = v
    else if (Array.isArray(v)) continue
    else if (v && typeof v === 'object') {
      const flat = {}
      for (const [ck, cv] of Object.entries(v).slice(0, 8)) {
        if (typeof cv === 'string' || typeof cv === 'number') flat[String(ck).slice(0, 40)] = String(cv).slice(0, 80)
      }
      out[key] = flat
    } else continue
    keys++
  }
  return keys ? out : null
}
