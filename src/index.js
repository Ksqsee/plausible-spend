import trackerSource from './tracker.client.js'
import dashboardHtml from './dashboard.html'
import loginHtml from './login.html'
import logoSvg from './logo.svg'
import gwSvg from './gw.svg'
import icons from './icons.js'
import icon180 from './app/icon-180.png'
import icon192 from './app/icon-192.png'
import icon512 from './app/icon-512.png'
import interFont from './fonts/inter-400-700.woff2'
import interTightFont from './fonts/inter-tight-500-700.woff2'
import monoFont from './fonts/dm-mono-400.woff2'
import monoMediumFont from './fonts/dm-mono-500.woff2'

// fonts are served from here so viewers' browsers never contact Google
const FONTS = { 'inter.woff2': interFont, 'inter-tight.woff2': interTightFont, 'dm-mono-400.woff2': monoFont, 'dm-mono-500.woff2': monoMediumFont }
import { handleEvent } from './ingest.js'
import { BadRequest, Forbidden, MAX_RANGE_DAYS, ads, breakdown, overview, parseQuery, realtime, resolveSites, search, sitesSummary, timeseries } from './stats.js'
import { syncAll } from './sync.js'
import { adsDeep, content, forms, funnel, gbp, insights, leads, months, outcomeStats, paths, rollupMonths, setInsightState, setOutcome, when, xray } from './deep.js'
import { localParts } from './ingest.js'
import { summary } from './summary.js'
import { heat } from './heat.js'
import { trends } from './trends.js'
import { adSetup, setAdRec, syncAdSetup } from './adsetup.js'
import { journey, simFunnel } from './sim.js'
import { importOpLeads, opLeadsBefore } from './opleads.js'
import { gscCompare } from './gsc.js'
import { capture, getShot, shotMeta } from './shots.js'
import { monitorStatus, runMonitor } from './monitor.js'
import { AUDIT_MAX_AGE, assess, getAudit, listAudits, liveData, refreshOneAudit, runAudit } from './audit.js'
import { MIN_PASSWORD_LENGTH, checkPassword, currentUser, ensureAdmin, generatePassword, login, logout, setPassword, verifyLogin } from './auth.js'
import { AuthorizationError, CimdFetchError, OAuthProvider } from '@cloudflare/workers-oauth-provider'
import { handleMcp } from './mcp.js'

// Headers every dashboard response carries: no framing, no MIME sniffing, no referrer to third parties.
const BASE_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  // same-origin, not no-referrer: with no-referrer Chrome sends "Origin: null" and the CSRF check below would refuse real logins
  'Referrer-Policy': 'same-origin',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()'
}

const json = (data, status = 200, extra) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...BASE_HEADERS, ...extra }
  })

// Pages get a per-request nonce so only our own inline script runs, never injected markup.
function page(htmlText, status = 200, extra) {
  const nonce = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))))
  const csp = [
    "default-src 'none'",
    `script-src 'nonce-${nonce}'`,
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self'",
    "img-src 'self' data: https://onecdn.io https://icons.duckduckgo.com https://cdn.jsdelivr.net https://tile.openstreetmap.org",
    "connect-src 'self'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'"
  ].join('; ')
  return new Response(htmlText.replace(/<script>/g, `<script nonce="${nonce}">`), {
    status,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Security-Policy': csp, ...BASE_HEADERS, ...extra }
  })
}

const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

function loginPage(error = '', username = '', status = 200) {
  return page(loginHtml.replace('<!--ERROR-->', escapeHtml(error)).replace('<!--USERNAME-->', escapeHtml(username)), status)
}

// State-changing requests must come from the dashboard itself, not from another site the user has open.
function sameOrigin(request, url) {
  const origin = request.headers.get('Origin')
  if (origin && origin !== 'null') return origin === url.origin
  return request.headers.get('Sec-Fetch-Site') === 'same-origin'
}

async function readJson(request) {
  if (!(request.headers.get('Content-Type') || '').includes('application/json')) throw new BadRequest('JSON body required')
  const text = await request.text()
  if (text.length > 10000) throw new BadRequest('body too large')
  try {
    return JSON.parse(text)
  } catch {
    throw new BadRequest('JSON body required')
  }
}

function adminOnly(user) {
  if (user.role !== 'admin') throw new Forbidden('admin only')
}

async function api(request, env, url, user) {
  const db = env.DB
  const path = url.pathname.slice('/api/'.length)
  const own = user.role === 'admin' ? null : user.company

  if (path === 'me') return json({ username: user.username, role: user.role, company: user.company })

  if (path === 'ad-setup' && request.method === 'GET') return json(await adSetup(db, own))
  if (path === 'ad-setup/rec' && request.method === 'POST') {
    const r = await setAdRec(db, own, user.username, await readJson(request))
    return json(r, r.error ? 400 : 200)
  }
  if (path === 'ad-setup/import' && request.method === 'POST') {
    adminOnly(user)
    const only = url.searchParams.get('company')
    if (!only || !/^[a-z0-9-]{1,40}$/.test(only)) throw new BadRequest('company required')
    const text = await request.text()
    if (text.length > 3_000_000) throw new BadRequest('too large')
    let body
    try { body = JSON.parse(text) } catch { throw new BadRequest('JSON expected') }
    const pick = (a) => (Array.isArray(a) ? a.filter((r) => r && typeof r === 'object').slice(0, 20000) : null)
    return json(await syncAdSetup(env, only, { ads: pick(body.ads), assets: pick(body.assets) }))
  }
  if (path === 'ad-setup/refresh' && request.method === 'POST') {
    adminOnly(user)
    const only = url.searchParams.get('company')
    return json(await syncAdSetup(env, only && /^[a-z0-9-]{1,40}$/.test(only) ? only : null))
  }

  if (path === 'sites') {
    const { results } = await db
      .prepare(
        `SELECT s.domain, s.name, s.company, s.favicon_url, s.logo_url, s.config, s.ads_account, s.gsc_property,
                c.name AS company_name, c.ads_account AS company_ads, c.logo_domain, c.sort, c.favicon_url AS company_favicon, c.logo_url AS company_logo
         FROM sites s LEFT JOIN companies c ON c.id = s.company
         WHERE ? IS NULL OR s.company = ?
         ORDER BY c.sort, c.name, s.domain = c.logo_domain DESC, s.name`
      )
      .bind(own, own)
      .all()
    return json(results.map((r) => ({ ...r, config: r.config ? JSON.parse(r.config) : null })))
  }
  if (path === 'tracking') {
    // Last event per site and what the tracker has seen in the last 7 days, for the setup view.
    adminOnly(user)
    const since = Date.now() - 7 * 86400000
    const { results } = await db
      .prepare(
        `SELECT site, MAX(ts) AS last_ts, COUNT(*) AS events, COUNT(DISTINCT name) AS kinds,
                GROUP_CONCAT(DISTINCT name) AS names
         FROM events WHERE ts > ? GROUP BY site`
      )
      .bind(since)
      .all()
    const { results: last } = await db
      .prepare(
        `SELECT site, MAX(ts) AS last_ts, MIN(ts) AS first_ts, COUNT(DISTINCT visitor_id || date) AS visits FROM events
         WHERE name = 'pageview' GROUP BY site`
      )
      .all()
    const lastBySite = new Map(last.map((r) => [r.site, r]))
    // visits a site usually gets per day, so a quiet test page is not mistaken for a broken snippet
    const perDay = (site) => {
      const r = lastBySite.get(site)
      if (!r) return 0
      const days = Math.max(1, (Date.now() - r.first_ts) / 86400000)
      return Math.round((r.visits / days) * 10) / 10
    }
    return json(results.map((r) => ({ ...r, per_day: perDay(r.site), names: r.names ? r.names.split(',') : [] })).concat(
      last.filter((r) => !results.some((x) => x.site === r.site)).map((r) => ({ site: r.site, last_ts: r.last_ts, per_day: perDay(r.site), events: 0, names: [] }))
    ))
  }
  if (path === 'sites-summary') {
    const from = url.searchParams.get('from')
    const to = url.searchParams.get('to')
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from || '') || !/^\d{4}-\d{2}-\d{2}$/.test(to || '') || from > to) {
      throw new BadRequest('from and to (YYYY-MM-DD) are required')
    }
    if ((new Date(to) - new Date(from)) / 86400000 > MAX_RANGE_DAYS) throw new BadRequest('range too long')
    const rows = await sitesSummary(db, from, to)
    if (!own) return json(rows)
    const mine = new Set((await db.prepare('SELECT domain FROM sites WHERE company = ?').bind(own).all()).results.map((r) => r.domain))
    return json(rows.filter((r) => mine.has(r.domain)))
  }
  if (path === 'sync' && request.method === 'POST') {
    adminOnly(user)
    const days = Math.min(Math.max(Number(url.searchParams.get('days')) || 30, 1), 400)
    const detail = url.searchParams.has('detail') ? Math.min(Math.max(Number(url.searchParams.get('detail')) || 0, 0), 90) : Math.min(days, 30)
    return json(await syncAll(env, days, detail))
  }
  if (path === 'gsc-check') {
    adminOnly(user)
    const to = localParts(Date.now()).date
    const from = new Date(Date.now() - 16 * 86400000).toISOString().slice(0, 10)
    return json(await gscCompare(env, from, to))
  }
  if (path === 'sync-log') {
    adminOnly(user)
    const { results } = await db.prepare('SELECT * FROM sync_log ORDER BY ts DESC LIMIT 40').all()
    return json(results)
  }
  if (path === 'op-leads' && request.method === 'POST') {
    adminOnly(user)
    const body = await readJson(request)
    const r = await importOpLeads(db, body.rows)
    if (r.error) throw new BadRequest(r.error)
    return json(r)
  }
  if (path === 'outcome' && request.method === 'POST') {
    const body = await readJson(request)
    const sites = await resolveSites(db, new URL('https://x/?scope=all'), user)
    const r = await setOutcome(db, sites, body, user.username)
    if (r.error) throw new BadRequest(r.error)
    return json(r)
  }
  if (path === 'insight-state' && request.method === 'POST') {
    const body = await readJson(request)
    return json(await setInsightState(db, body.key, body.state, own || 'admin'))
  }

  // --- page screenshots for heatmaps ---
  if (path === 'shot') {
    const sites = await resolveSites(db, url, user)
    const site = url.searchParams.get('site')
    const page = (url.searchParams.get('xpage') || '/').slice(0, 300)
    const device = url.searchParams.get('device') === 'mobile' ? 'mobile' : 'desktop'
    if (!site || !sites.includes(site) || !page.startsWith('/')) throw new BadRequest('site and page required')
    if (request.method === 'POST') {
      const recent = await shotMeta(env, site, page, device)
      if (recent && recent.v === 2 && Date.now() - recent.ts < 10 * 60000) return json(recent)
      const meta = await capture(env, site, page, device)
      return json(meta)
    }
    if (url.searchParams.get('meta')) return json((await shotMeta(env, site, page, device)) || null)
    const shot = await getShot(env, site, page, device)
    if (!shot) return json({ error: 'no screenshot' }, 404)
    return new Response(shot.image, { headers: { ...BASE_HEADERS, 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=300' } })
  }

  // --- uptime and snippet watch ---
  if (path === 'monitor') {
    const sites = await resolveSites(db, url, user)
    return json(await monitorStatus(env, sites))
  }
  if (path === 'monitor-run' && request.method === 'POST') {
    adminOnly(user)
    await runMonitor(env)
    return json({ ok: true })
  }

  // --- website check ---
  if (path === 'audit' || path === 'audits') {
    const sites = await resolveSites(db, url, user)
    const site = url.searchParams.get('site')
    if (!site || !sites.includes(site)) throw new BadRequest('site required')
    const to = new Date().toISOString().slice(0, 10)
    const from = new Date(Date.now() - 28 * 86400000).toISOString().slice(0, 10)
    if (path === 'audits') {
      const list = await listAudits(env, site)
      const out = []
      for (const a of list) {
        const g = assess(a, await liveData(db, site, a.page, from, to))
        out.push({ page: a.page, ts: a.ts, potential: g.potential.leads, issues: g.metrics.filter((m) => m.status === 'bad' || m.status === 'warn').length + g.basics.filter((x) => !x.ok).length })
      }
      out.sort((x, y) => (x.page === '/' ? -1 : y.page === '/' ? 1 : x.page.localeCompare(y.page)))
      return json({ pages: out })
    }
    const page = (url.searchParams.get('xpage') || '/').slice(0, 300)
    if (!page.startsWith('/')) throw new BadRequest('page required')
    let a = await getAudit(env, site, page)
    // each run starts a real browser: at most one per page every ten minutes
    if (request.method === 'POST' && !(a && Date.now() - a.ts < 10 * 60000)) a = await runAudit(env, site, page)
    if (!a) return json({ audit: null, max_age: AUDIT_MAX_AGE })
    const live = await liveData(db, site, page, from, to)
    const g = assess(a, live)
    return json({ ts: a.ts, page, site, max_age: AUDIT_MAX_AGE, ...g, live: { tracked_days: live.tracked_days, speed: live.speed, search: { ...live.search, queries: live.search.queries.slice(0, 12) }, visits: live.visits, leads: live.leads }, net: a.net, facts: { title: a.facts.title, description: a.facts.description, url: a.facts.url } })
  }

  // --- monthly memory ---
  if (path === 'rollup' && request.method === 'POST') {
    adminOnly(user)
    await rollupMonths(db, recentMonths(Math.min(Math.max(Number(url.searchParams.get('months')) || 2, 1), 30)))
    return json({ ok: true })
  }

  // --- accounts ---
  if (path === 'me/password' && request.method === 'POST') {
    const body = await readJson(request)
    if (!(await checkPassword(env, user.id, body.current))) throw new BadRequest('Das aktuelle Passwort stimmt nicht.')
    if (typeof body.next !== 'string' || body.next.length < MIN_PASSWORD_LENGTH || body.next.length > 200) {
      throw new BadRequest('Das neue Passwort braucht mindestens ' + MIN_PASSWORD_LENGTH + ' Zeichen.')
    }
    await setPassword(env, user.id, body.next)
    return json({ ok: true })
  }
  if (path === 'users') {
    adminOnly(user)
    if (request.method === 'GET') {
      const { results } = await db
        .prepare(
          `SELECT c.id AS company, c.name, u.username, u.last_login, u.disabled, u.created_at
           FROM companies c LEFT JOIN users u ON u.company = c.id AND u.role = 'company' ORDER BY c.sort, c.name`
        )
        .all()
      return json(results)
    }
    if (request.method === 'POST') {
      // create or reset a company login; returns the password once, it is not stored in readable form
      const body = await readJson(request)
      const company = await db.prepare('SELECT id FROM companies WHERE id = ?').bind(String(body.company || '')).first()
      if (!company) throw new BadRequest('unknown company')
      if (body.action === 'disable') {
        await db.batch([
          db.prepare("UPDATE users SET disabled = 1 WHERE company = ? AND role = 'company'").bind(company.id),
          db.prepare("DELETE FROM auth_sessions WHERE user_id IN (SELECT id FROM users WHERE company = ? AND role = 'company')").bind(company.id)
        ])
        return json({ ok: true })
      }
      const password = body.password ? String(body.password) : generatePassword()
      if (password.length < MIN_PASSWORD_LENGTH || password.length > 200) throw new BadRequest('Das Passwort braucht mindestens ' + MIN_PASSWORD_LENGTH + ' Zeichen.')
      let row = await db.prepare("SELECT id FROM users WHERE company = ? AND role = 'company'").bind(company.id).first()
      if (!row) {
        await db
          .prepare("INSERT INTO users (username, role, company, pw_hash, pw_salt, pw_iter, created_at) VALUES (?, 'company', ?, 'x', '00', 1, ?)")
          .bind(company.id, company.id, Date.now())
          .run()
        row = await db.prepare("SELECT id FROM users WHERE company = ? AND role = 'company'").bind(company.id).first()
      }
      await setPassword(env, row.id, password)
      return json({ username: company.id, password })
    }
  }

  const sites = await resolveSites(db, url, user)
  if (path === 'realtime') return json(await realtime(db, sites))

  const q = parseQuery(url, sites)
  switch (path) {
    case 'overview':
      return json(await overview(db, q))
    case 'timeseries':
      return json(await timeseries(db, q))
    case 'breakdown': {
      const limit = Math.min(Math.max(Number(url.searchParams.get('limit')) || 50, 1), 500)
      return json(await breakdown(db, q, url.searchParams.get('dim'), limit))
    }
    case 'ads':
      return json(await ads(db, q))
    case 'search':
      return json(await search(db, q))
    case 'leads':
      return json(await leads(db, q))
    case 'funnel':
      return json(await funnel(db, q))
    case 'forms':
      return json(await forms(db, q))
    case 'content':
      return json(await content(db, q))
    case 'xray':
      return json(await xray(db, q, url.searchParams.get('xpage')))
    case 'when':
      return json(await when(db, q))
    case 'paths':
      return json(await paths(db, q))
    case 'summary':
      return json(await summary(db, q))
    case 'simfunnel':
      return json(await simFunnel(db, q))
    case 'before':
      return json(await opLeadsBefore(db, q.sites))
    case 'journey':
      return json(await journey(db, q))
    case 'heat':
      return json(await heat(db, q, (url.searchParams.get('xpage') || '/').slice(0, 300), url.searchParams.get('device') === 'mobile' ? 'mobile' : 'desktop'))
    case 'months':
      return json(await months(db, q))
    case 'trends':
      return json(await trends(db, q))
    case 'ads-deep':
      return json(await adsDeep(db, q))
    case 'gbp':
      return json(await gbp(db, q))
    case 'insights':
      return json(await insights(db, q, own || 'admin', await checkFindings(env, db, q.sites)))
    default:
      return json({ error: 'not found' }, 404)
  }
}

// This month and the ones before it, as YYYY-MM.
function recentMonths(n) {
  const today = localParts(Date.now()).date
  const out = []
  let y = Number(today.slice(0, 4))
  let m = Number(today.slice(5, 7))
  for (let i = 0; i < n; i++) {
    out.push(y + '-' + String(m).padStart(2, '0'))
    m--
    if (!m) { m = 12; y-- }
  }
  return out
}

const RETENTION_DAYS = 760

async function purgeOld(db) {
  const cutoff = Date.now() - RETENTION_DAYS * 86400000
  await db.batch([
    db.prepare('DELETE FROM events WHERE ts < ?').bind(cutoff),
    db.prepare('DELETE FROM heat_clicks WHERE date < ?').bind(new Date(cutoff).toISOString().slice(0, 10)),
    db.prepare('DELETE FROM sessions WHERE last_ts < ?').bind(cutoff),
    db.prepare('DELETE FROM auth_sessions WHERE expires_at < ?').bind(Date.now()),
    db.prepare('DELETE FROM login_attempts WHERE first_at < ? AND locked_until < ?').bind(Date.now() - 86400000, Date.now())
  ])
}

const MONITOR_CRON = '*/30 * * * *'

// Website-check findings for the "Chancen" list: measured gaps worth an enquiry or more a month,
// and missing basics that matter (contact visible, phone tappable, legal pages).
async function checkFindings(env, db, sites) {
  const out = []
  const to = new Date().toISOString().slice(0, 10)
  const from = new Date(Date.now() - 28 * 86400000).toISOString().slice(0, 10)
  const names = Object.fromEntries((await db.prepare('SELECT domain, name FROM sites').all()).results.map((r) => [r.domain, r.name]))
  let budget = 24
  for (const site of sites) {
    if (budget <= 0) break
    const audits = await listAudits(env, site)
    for (const a of audits) {
      if (budget-- <= 0) break
      let g
      try {
        g = assess(a, await liveData(db, site, a.page, from, to))
      } catch (e) {
        continue
      }
      const where = `${names[site] || site}${a.page === '/' ? '' : ' ' + a.page}`
      for (const m of g.metrics) {
        if ((m.status !== 'bad' && m.status !== 'warn') || !m.fix) continue
        const worth = (m.leads || 0) >= 0.5 || (m.visits || 0) >= 10 || m.status === 'bad'
        if (!worth) continue
        const gain = (m.leads || 0) >= 0.5 ? `, ≈ +${String(Math.round(m.leads * 10) / 10).replace('.', ',')} Anfragen/Monat` : (m.visits || 0) >= 10 ? `, ≈ +${Math.round(m.visits)} Besucher/Monat` : ''
        out.push({
          kind: 'website_check',
          severity: (m.leads || 0) >= 1 ? 'high' : 'medium',
          area: 'Website',
          site,
          title: `${where}: ${m.title} ${m.display}${m.target ? ' (Ziel ' + m.target + ')' : ''}${gain}`,
          detail: m.why + ' Grundlage: ' + m.basis + '.',
          action: m.fix,
          value: null
        })
      }
      for (const b of g.basics) {
        if (b.ok || b.weight < 3) continue
        out.push({ kind: 'website_check', severity: 'medium', area: 'Website', site, title: `${where}: nicht erfüllt: ${b.title}`, detail: b.found + '.', action: b.fix, value: null })
      }
    }
  }
  return out
}

// ---------- sign-in for Claude and other MCP clients (OAuth) ----------
// The page asks for a dashboard login and shows who is asking and where the access goes.
// A company login grants only its own company's numbers; access is read-only.
const MCP_SCOPE = 'analytics:read'

function consentHtml(d, handle, error, username) {
  const e = escapeHtml
  const who = d.clientDomain ? `<b>${e(d.clientName)}</b> (${e(d.clientDomain)})` : `<b>${e(d.clientName)}</b>`
  return `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow"><title>Zugriff erlauben · Gruppenwerk Analytics</title><link rel="icon" type="image/svg+xml" href="/logo.svg?v=3">
<style>
@font-face { font-family: "Inter"; font-style: normal; font-weight: 400 700; font-display: swap; src: url(/f/inter.woff2) format("woff2"); }
:root { color-scheme: light; --bg: #fafafb; --card: #fff; --text: #17171f; --text-2: #55556a; --text-3: #8b8b9e; --line: #e4e4eb; --accent: #5266eb; --accent-soft: #eef0fd; --down: #d33f5e; --warn: #b26a00; }
@media (prefers-color-scheme: dark) { :root { color-scheme: dark; --bg: #0d0d12; --card: #15151c; --text: #ececf3; --text-2: #b3b3c4; --text-3: #7c7c90; --line: #2a2a35; --accent: #7b8cff; --accent-soft: #1c2040; --down: #f06783; --warn: #f0a640; } }
* { box-sizing: border-box; } html, body { margin: 0; }
body { background: var(--bg); color: var(--text); font: 15px/1.5 Inter, ui-sans-serif, system-ui, sans-serif; -webkit-font-smoothing: antialiased; min-height: 100vh; display: grid; place-items: center; padding: 24px 16px; }
main { width: 100%; max-width: 420px; background: var(--card); border: 1px solid var(--line); border-radius: 18px; padding: 28px; }
.brand { display: flex; align-items: center; gap: 10px; font-weight: 600; margin-bottom: 22px; } .brand img { width: 28px; height: 28px; border-radius: 8px; }
h1 { margin: 0 0 8px; font-size: 23px; line-height: 1.25; letter-spacing: -.02em; }
p { margin: 0 0 14px; color: var(--text-2); }
ul { margin: 0 0 18px; padding-left: 18px; color: var(--text-2); font-size: 14px; } li { margin: 3px 0; }
.warn { color: var(--warn); font-weight: 600; }
form { display: flex; flex-direction: column; gap: 12px; }
label { display: flex; flex-direction: column; gap: 6px; font-size: 13px; font-weight: 500; color: var(--text-2); }
input { font: inherit; color: var(--text); background: var(--card); border: 1px solid var(--line); border-radius: 10px; padding: 11px 13px; }
input:focus { outline: none; border-color: var(--accent); box-shadow: 0 0 0 4px var(--accent-soft); }
.row { display: flex; gap: 10px; margin-top: 6px; }
button { flex: 1; font: 600 15px Inter, sans-serif; border-radius: 10px; padding: 12px; cursor: pointer; border: 1px solid var(--line); background: none; color: var(--text); }
button.go { background: var(--accent); border-color: var(--accent); color: #fff; }
.err { padding: 10px 13px; border-radius: 10px; font-size: 14px; color: var(--down); background: color-mix(in srgb, var(--down) 10%, transparent); margin: 0; }
</style></head><body><main>
<div class="brand"><img src="/logo.svg?v=3" alt="">Gruppenwerk Analytics</div>
<h1>${who} möchte deine Zahlen lesen</h1>
<p>Nach dem Erlauben kann diese App Besucher, Anfragen, Google-Anzeigen und Google-Suche abrufen, mit den Rechten des Logins unten.</p>
<ul><li>Nur lesen: nichts wird geändert (Admins können Daten neu von Google abrufen lassen).</li><li>Ein Firmen-Login sieht nur die eigene Firma.</li><li>Der Zugang geht an <b>${e(d.redirectHost)}</b>.</li></ul>
${d.redirectIsLoopback ? '<p class="warn">Der Zugang geht an ein Programm auf diesem Computer. Nur fortfahren, wenn du die Anmeldung gerade selbst dort gestartet hast.</p>' : ''}
${d.clientDomain ? '' : '<p style="font-size:13px;color:var(--text-3)">Der Name der App ist von ihr selbst angegeben.</p>'}
<form method="post" action="/authorize" autocomplete="on">
${error ? `<p class="err" role="alert">${e(error)}</p>` : ''}
<input type="hidden" name="handle" value="${e(handle)}">
<label>Benutzername<input name="username" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="64" value="${e(username || '')}" ${username ? '' : 'autofocus'}></label>
<label>Passwort<input name="password" type="password" autocomplete="current-password" maxlength="200" ${username ? 'autofocus' : ''}></label>
<div class="row"><button type="submit" name="decision" value="deny" formnovalidate>Ablehnen</button><button class="go" type="submit" name="decision" value="approve">Erlauben</button></div>
</form></main></body></html>`
}

function consentResponse(html, headers, status = 200) {
  const h = new Headers(headers || {})
  h.set('Content-Type', 'text/html; charset=utf-8')
  h.set('Cache-Control', 'no-store')
  h.set('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; font-src 'self'; img-src 'self'; frame-ancestors 'none'; base-uri 'none'")
  for (const [k, v] of Object.entries(BASE_HEADERS)) if (!h.has(k)) h.set(k, v)
  return new Response(html, { status, headers: h })
}

async function authorize(request, env, url) {
  const oauth = env.OAUTH_PROVIDER
  try {
    if (request.method === 'GET') {
      const req = await oauth.parseAuthRequest(request)
      const details = await oauth.describeConsent(req)
      const consent = await oauth.beginConsent(req)
      // what the page showed, so a mistyped password can show it again with the same handle
      await env.OAUTH_KV.put('gw-consent:' + consent.handle, JSON.stringify(details), { expirationTtl: 900 })
      return consentResponse(consentHtml(details, consent.handle), consent.headers)
    }
    if (request.method !== 'POST') return new Response('Method not allowed', { status: 405 })
    if (!sameOrigin(request, url)) return new Response('Anmeldung nur über diese Seite möglich.', { status: 403 })
    const form = await request.formData()
    const handle = String(form.get('handle') || '').slice(0, 300)
    if (form.get('decision') !== 'approve') {
      const denied = await oauth.denyConsent(request, handle)
      return new Response(null, { status: 302, headers: denied.headers })
    }
    const username = String(form.get('username') || '')
    const checked = await verifyLogin(request, env, username, form.get('password'))
    if (checked.error) {
      const details = JSON.parse((await env.OAUTH_KV.get('gw-consent:' + handle)) || 'null')
      if (!details) return new Response('Die Seite ist abgelaufen. Bitte die Anmeldung in der App neu starten.', { status: 400, headers: { 'Content-Type': 'text/plain; charset=utf-8' } })
      return consentResponse(consentHtml(details, handle, checked.error, username.slice(0, 64)), null, checked.status)
    }
    const user = checked.user
    const approved = await oauth.approveConsent(request, handle, { scope: [MCP_SCOPE] })
    await env.OAUTH_KV.delete('gw-consent:' + handle)
    const { redirectTo } = await oauth.completeAuthorization({
      request: approved.request,
      userId: String(user.id),
      metadata: { username: user.username },
      scope: [MCP_SCOPE],
      props: { userId: user.id }
    })
    approved.headers.set('Location', redirectTo)
    return new Response(null, { status: 302, headers: approved.headers })
  } catch (error) {
    if (error instanceof AuthorizationError && error.redirectTo) return Response.redirect(error.redirectTo, 302)
    if (error instanceof AuthorizationError || error instanceof CimdFetchError) {
      const message = error instanceof AuthorizationError ? error.description || 'Ungültige Anfrage.' : 'Diese App konnte nicht geprüft werden.'
      return new Response(message + ' Bitte die Anmeldung in der App neu starten.', { status: 400, headers: { 'Content-Type': 'text/plain; charset=utf-8', ...BASE_HEADERS } })
    }
    throw error
  }
}

// /mcp with a valid token: the user is read fresh, so a disabled login loses access at once
const mcpApi = {
  async fetch(request, env, ctx) {
    if (!ctx.auth || !ctx.auth.scope || !ctx.auth.scope.includes(MCP_SCOPE)) return json({ error: 'insufficient_scope' }, 403)
    const row = await env.DB.prepare('SELECT id, username, role, company, disabled FROM users WHERE id = ?').bind(ctx.props && ctx.props.userId).first()
    if (!row || row.disabled) return json({ error: 'login disabled' }, 401)
    const user = { id: row.id, username: row.username, role: row.role, company: row.company }
    return handleMcp(request, env, user, api, ctx)
  }
}

const providers = new Map()
function oauthProvider(origin) {
  if (!providers.has(origin)) {
    providers.set(origin, new OAuthProvider({
      apiRoute: '/mcp',
      apiHandler: mcpApi,
      defaultHandler: app,
      authorizeEndpoint: '/authorize',
      tokenEndpoint: '/oauth/token',
      clientRegistrationEndpoint: '/oauth/register',
      clientIdMetadataDocumentEnabled: true,
      scopesSupported: [MCP_SCOPE],
      requiredScopes: [MCP_SCOPE],
      resourceMetadata: { resource: origin + '/mcp', authorization_servers: [origin], resource_name: 'Gruppenwerk Analytics' },
      // a grant lives while it is used and ends after 60 days without use
      refreshTokenIdleTTL: 60 * 86400
    }))
  }
  return providers.get(origin)
}

const app = {
  async fetch(request, env) {
    const url = new URL(request.url)

    // --- public: tracker, event intake, logos ---
    if (url.pathname === '/s.js') {
      return new Response(trackerSource, {
        headers: {
          'Content-Type': 'application/javascript; charset=utf-8',
          'Cache-Control': 'public, max-age=3600',
          'Access-Control-Allow-Origin': '*',
          'X-Content-Type-Options': 'nosniff'
        }
      })
    }
    if (url.pathname === '/e') return handleEvent(request, env)
    if (url.pathname === '/logo.svg' || url.pathname === '/favicon.ico' || url.pathname === '/gw.svg') {
      return new Response(url.pathname === '/gw.svg' ? gwSvg : logoSvg, {
        headers: { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'public, max-age=86400', 'X-Content-Type-Options': 'nosniff' }
      })
    }
    // home-screen app: icons and manifest
    const appIcon = { '/apple-touch-icon.png': icon180, '/icon-192.png': icon192, '/icon-512.png': icon512 }[url.pathname]
    if (appIcon) {
      return new Response(appIcon, { headers: { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=604800', 'X-Content-Type-Options': 'nosniff' } })
    }
    if (url.pathname === '/manifest.webmanifest') {
      return new Response(
        JSON.stringify({
          name: 'Gruppenwerk Analytics',
          short_name: 'Analytics',
          start_url: '/',
          scope: '/',
          display: 'standalone',
          background_color: '#f7f7f8',
          theme_color: '#f7f7f8',
          icons: [
            { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
            { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
          ]
        }),
        { headers: { 'Content-Type': 'application/manifest+json', 'Cache-Control': 'public, max-age=86400' } }
      )
    }
    const icon = url.pathname.match(/^\/i\/([a-z0-9-]+)\.svg$/)
    if (icon && Object.prototype.hasOwnProperty.call(icons, icon[1])) {
      return new Response(icons[icon[1]], {
        headers: { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'public, max-age=604800', 'X-Content-Type-Options': 'nosniff' }
      })
    }
    const font = url.pathname.match(/^\/f\/([a-z0-9-]+\.woff2)$/)
    if (font && Object.prototype.hasOwnProperty.call(FONTS, font[1])) {
      return new Response(FONTS[font[1]], {
        headers: { 'Content-Type': 'font/woff2', 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' }
      })
    }
    if (url.pathname === '/robots.txt') return new Response('User-agent: *\nDisallow: /\n', { headers: { 'Content-Type': 'text/plain' } })

    // --- login / logout ---
    if (url.pathname === '/login') {
      await ensureAdmin(env)
      if (request.method === 'GET') return (await currentUser(request, env)) ? Response.redirect(url.origin + '/', 303) : loginPage()
      if (request.method !== 'POST') return new Response('Method not allowed', { status: 405 })
      if (!sameOrigin(request, url)) return loginPage('Anmeldung nur über diese Seite möglich.', '', 403)
      const form = await request.formData().catch(() => null)
      const username = form ? String(form.get('username') || '') : ''
      const result = await login(request, env, username, form ? form.get('password') : '')
      if (result.error) return loginPage(result.error, username.slice(0, 64), result.status)
      return new Response(null, { status: 303, headers: { Location: '/', 'Set-Cookie': result.cookie, 'Cache-Control': 'no-store' } })
    }
    if (url.pathname === '/authorize') return authorize(request, env, url)
    if (url.pathname === '/logout') {
      if (request.method !== 'POST' || !sameOrigin(request, url)) return new Response('Method not allowed', { status: 405 })
      return new Response(null, { status: 303, headers: { Location: '/login', 'Set-Cookie': await logout(request, env), 'Cache-Control': 'no-store' } })
    }

    // --- everything else needs a signed-in user ---
    const user = await currentUser(request, env)
    if (url.pathname.startsWith('/api/')) {
      if (!user) return json({ error: 'login required' }, 401)
      if (request.method !== 'GET' && request.method !== 'HEAD' && !sameOrigin(request, url)) return json({ error: 'forbidden' }, 403)
      try {
        return await api(request, env, url, user)
      } catch (e) {
        if (e instanceof BadRequest) return json({ error: e.message }, 400)
        if (e instanceof Forbidden) return json({ error: 'forbidden' }, 403)
        console.error(e)
        return json({ error: 'internal error' }, 500)
      }
    }
    if (url.pathname === '/' || url.pathname === '/index.html') {
      if (!user) return Response.redirect(url.origin + '/login', 303)
      return page(dashboardHtml)
    }
    return new Response('Not found', { status: 404, headers: BASE_HEADERS })
  }
}

export default {
  fetch(request, env, ctx) {
    return oauthProvider(new URL(request.url).origin).fetch(request, env, ctx)
  },

  async scheduled(event, env, ctx) {
    // the half-hourly run only watches whether the sites are up and still carry the snippet
    if (event.cron === MONITOR_CRON) {
      ctx.waitUntil(runMonitor(env).catch((e) => console.log('monitor failed', e && e.message)))
      return
    }
    // Keyword level tables are large: the full 30 days once a night, the last 3 days otherwise.
    const nightly = new Date(event.scheduledTime).getUTCHours() < 6
    ctx.waitUntil(syncAll(env, 30, nightly ? 30 : 3))
    // how the Google Ads accounts are set up (campaigns, targeting, ads, assets)
    ctx.waitUntil(syncAdSetup(env).catch((e) => console.log('ad setup failed', e && e.message)))
    // visit data is kept for 25 months, then deleted (data minimisation)
    if (nightly) {
      ctx.waitUntil(purgeOld(env.DB))
      // the monthly memory: this month so far and last month, kept for good
      ctx.waitUntil(rollupMonths(env.DB, recentMonths(2)))
    }
    // keep the website check fresh: re-check the stalest home page, one per run
    ctx.waitUntil(refreshOneAudit(env).catch((e) => console.log('audit refresh failed', e && e.message)))
  }
}
