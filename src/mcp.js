// MCP endpoint (/mcp): the dashboard's numbers for Claude and other MCP clients.
//
// Read-only. Every tool goes through the same api() function the dashboard calls, with the
// signed-in user's rights, so the numbers match the dashboard and a company login only ever sees
// its own company. Sign-in is OAuth (see index.js); this module only sees the verified user.

import { McpServer, createMcpHandler } from '@modelcontextprotocol/server'
import { z } from 'zod'
import { localParts } from './ingest.js'
import { syncAll } from './sync.js'

const MAX_TEXT = 90000

const INSTRUCTIONS = `Gruppenwerk Analytics: Besucher, Anfragen, Google-Anzeigen und Google-Suche der Websites der Gruppenwerk-Firmen (Handwerksbetriebe in Hamburg und Umgebung).
Zuerst firmen_und_websites aufrufen: Es nennt die Firmen-IDs (z. B. brink, hantke) und Website-Domains, die alle anderen Werkzeuge als "firma" oder "website" erwarten.
Zeitraum: "tage" (Standard 30, bis heute) oder "von"/"bis" als JJJJ-MM-TT. Höchstens 400 Tage.
"Anfragen" sind echte Kontaktaufnahmen über die Website (Formular, Anruf-Tipp, WhatsApp, E-Mail); Google zählt eigene "Conversions", die davon abweichen können.
Alles ist nur lesend. Änderungen an Google-Ads-Kampagnen laufen nicht hierüber.`

// The periods the dashboard offers, as explicit dates.
function period(args) {
  if (args.von && args.bis) return { from: args.von, to: args.bis }
  const today = localParts(Date.now()).date
  const days = Math.min(Math.max(Math.round(args.tage || 30), 1), 400)
  const from = new Date(Date.parse(today + 'T12:00:00Z') - (days - 1) * 86400000).toISOString().slice(0, 10)
  return { from, to: today }
}

const scopeArgs = {
  firma: z.string().max(40).optional().describe('Firmen-ID aus firmen_und_websites, z. B. "brink". Ohne firma und website: alle Firmen (nur Admin).'),
  website: z.string().max(120).optional().describe('Einzelne Website (Domain aus firmen_und_websites) statt der ganzen Firma.')
}
const periodArgs = {
  tage: z.number().int().min(1).max(400).optional().describe('Die letzten N Tage bis heute. Standard 30.'),
  von: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe('Startdatum JJJJ-MM-TT (zusammen mit bis).'),
  bis: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe('Enddatum JJJJ-MM-TT (zusammen mit von).')
}

const READ_ONLY = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }

function text(data, note) {
  let s = JSON.stringify(data)
  if (s.length > MAX_TEXT) s = s.slice(0, MAX_TEXT) + ' …[gekürzt: Ergebnis zu groß, bitte Zeitraum, Firma oder Website eingrenzen]'
  return { content: [{ type: 'text', text: (note ? note + '\n' : '') + s }] }
}
function fail(message) {
  return { content: [{ type: 'text', text: message }], isError: true }
}

// The paths of the dashboard API that only read and that a tool may reach with "abfrage".
const READ_PATHS = ['overview', 'timeseries', 'breakdown', 'ads', 'search', 'leads', 'funnel', 'forms', 'content', 'when', 'paths', 'summary',
  'months', 'trends', 'ads-deep', 'gbp', 'insights', 'journey', 'simfunnel', 'before', 'realtime', 'monitor', 'audits', 'audit', 'xray', 'heat',
  'sites-summary', 'tracking', 'sync-log', 'gsc-check']

export async function handleMcp(request, env, user, api, ctx) {
  // one dashboard API call, as this user, through the same code the dashboard uses
  const call = async (path, params, method = 'GET') => {
    const url = new URL('https://mcp.internal/api/' + path)
    for (const [k, v] of Object.entries(params || {})) if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v))
    const res = await api(new Request(url, { method }), env, url, user)
    const body = await res.json()
    if (res.status >= 400) throw new Error(body && body.error ? body.error : 'HTTP ' + res.status)
    return body
  }
  const scope = (args) => {
    if (args.website) return { site: args.website }
    if (args.firma) return { scope: 'company:' + args.firma }
    return { scope: 'all' }
  }
  const query = (args, extra) => ({ ...scope(args), ...period(args), ...extra })
  const tool = (fn) => async (args) => {
    try {
      return await fn(args || {})
    } catch (e) {
      return fail('Fehler: ' + (e && e.message ? e.message : String(e)))
    }
  }

  const factory = () => {
    const server = new McpServer({ name: 'gruppenwerk-analytics', title: 'Gruppenwerk Analytics', version: '1.0.0' }, { instructions: INSTRUCTIONS })

    server.registerTool('firmen_und_websites', {
      title: 'Firmen und Websites',
      description: 'Alle Firmen mit ihren Websites, Google-Ads-Konten und Search-Console-Properties. Liefert die IDs, die die anderen Werkzeuge brauchen.',
      inputSchema: z.object({}),
      annotations: READ_ONLY
    }, tool(async () => {
      const sites = await call('sites')
      const out = {}
      for (const s of sites) {
        const c = (out[s.company] = out[s.company] || { firma: s.company, name: s.company_name, google_ads_konten: s.company_ads || null, websites: [] })
        c.websites.push({ website: s.domain, name: s.name, google_ads_konto: s.ads_account || null, search_console: s.gsc_property || null })
      }
      return text({ angemeldet_als: user.username, rolle: user.role, firmen: Object.values(out) })
    }))

    server.registerTool('ueberblick', {
      title: 'Überblick',
      description: 'Die wichtigsten Zahlen einer Firma oder Website im Zeitraum mit Vergleich zum Vorzeitraum: Besucher, Anfragen, Quellen, Werbekosten, Google-Suche, Hinweise. Guter Einstieg.',
      inputSchema: z.object({ ...scopeArgs, ...periodArgs }),
      annotations: READ_ONLY
    }, tool(async (a) => text(await call('summary', query(a)))))

    server.registerTool('anfragen', {
      title: 'Anfragen',
      description: 'Anfragen über die Website im Zeitraum: Art (Formular, Anruf, WhatsApp, E-Mail), Herkunft (Google-Anzeige, Google-Suche, direkt …), Seiten und Verlauf. Abgebrochene Antipper zählen nicht als Anfrage.',
      inputSchema: z.object({ ...scopeArgs, ...periodArgs }),
      annotations: READ_ONLY
    }, tool(async (a) => text(await call('leads', query(a)))))

    server.registerTool('website_besucher', {
      title: 'Website-Besucher',
      description: 'Besucherzahlen im Zeitraum und eine Aufschlüsselung nach einer Dimension: page (Seiten), source (Quellen), city, region, device, referrer, utm_campaign, utm_term, event, hostname u. a.',
      inputSchema: z.object({
        ...scopeArgs, ...periodArgs,
        nach: z.enum(['page', 'source', 'referrer', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'country', 'region', 'city', 'device', 'browser', 'os', 'event', 'label', 'hostname', 'site']).optional().describe('Aufschlüsselung, Standard page'),
        anzahl: z.number().int().min(1).max(200).optional().describe('Wie viele Zeilen der Aufschlüsselung, Standard 30')
      }),
      annotations: READ_ONLY
    }, tool(async (a) => {
      const q = query(a)
      const [overview, rows] = await Promise.all([call('overview', q), call('breakdown', { ...q, dim: a.nach || 'page', limit: a.anzahl || 30 })])
      return text({ zeitraum: { von: q.from, bis: q.to }, ueberblick: overview, nach: a.nach || 'page', zeilen: rows })
    }))

    server.registerTool('werbung', {
      title: 'Google-Anzeigen: Ergebnisse',
      description: 'Ergebnisse der Google-Anzeigen im Zeitraum: Kosten, Klicks, Anfragen je Kampagne, Keywords (mit Bewertungsgrundlage), echte Suchbegriffe, Stunden, Geräte, Zielseiten und Anteil an möglichen Einblendungen.',
      inputSchema: z.object({
        ...scopeArgs, ...periodArgs,
        kampagne: z.string().max(120).optional().describe('Nur Kampagnen, deren Name diesen Text enthält'),
        anzahl: z.number().int().min(1).max(500).optional().describe('Höchstens so viele Keywords und Suchbegriffe, nach Klicks sortiert. Standard 60.')
      }),
      annotations: READ_ONLY
    }, tool(async (a) => {
      const q = query(a)
      const [ads, deep] = await Promise.all([call('ads', q), call('ads-deep', q)])
      const n = a.anzahl || 60
      const match = (name) => !a.kampagne || String(name || '').toLowerCase().includes(a.kampagne.toLowerCase())
      const top = (list) => list.filter((r) => match(r.campaign)).sort((x, y) => (y.clicks || 0) - (x.clicks || 0) || (y.spend || 0) - (x.spend || 0))
      const kws = top(deep.keywords), terms = top(deep.search_terms)
      return text({
        zeitraum: { von: q.from, bis: q.to },
        summe: ads.totals,
        messung_seit: ads.tracking_since,
        kampagnen: ads.results.filter((r) => match(r.campaign)),
        anteil_einblendungen: deep.share.filter((r) => match(r.campaign)),
        keywords: kws.slice(0, n),
        keywords_gesamt: kws.length,
        suchbegriffe: terms.slice(0, n),
        suchbegriffe_gesamt: terms.length,
        stunden: deep.segments.hour,
        geraete: deep.segments.device,
        zielseiten: deep.segments.url
      })
    }))

    server.registerTool('kampagnen_einrichtung', {
      title: 'Google-Anzeigen: Einrichtung',
      description: 'Wie die Google-Ads-Kampagnen einer Firma eingerichtet sind: Status, Budget, Gebot, Gebiet, Zeiten, Anzeigengruppen mit Keywords, Anzeigentexte, Ausschlüsse, Erweiterungen, Prüfhinweise und Vorschläge. Stand des letzten Abrufs (alle 6 Stunden).',
      inputSchema: z.object({
        firma: z.string().max(40).describe('Firmen-ID, z. B. "brink"'),
        kampagne: z.string().max(120).optional().describe('Nur Kampagnen, deren Name diesen Text enthält'),
        kurz: z.boolean().optional().describe('true: nur Status, Budget, Gebot und Anzahl Keywords je Kampagne, ohne Texte und Keyword-Listen')
      }),
      annotations: READ_ONLY
    }, tool(async (a) => {
      const d = await call('ad-setup')
      const co = d.companies.find((c) => c.id === a.firma)
      if (!co) return fail('Keine Einrichtung für diese Firma gefunden. Firmen-IDs nennt firmen_und_websites.')
      if (!co.setup) return text({ firma: co.id, konto: co.account, stand: co.fetched_ts, fehler: co.error || 'noch kein Abruf' })
      const match = (name) => !a.kampagne || name.toLowerCase().includes(a.kampagne.toLowerCase())
      let camps = co.setup.campaigns.filter((c) => match(c.name))
      if (a.kurz) {
        camps = camps.map((c) => ({ id: c.id, name: c.name, status: c.status, budget_pro_tag: c.budget, gebot: c.bidding, hoechstgebot: c.ceiling,
          gruppen: c.groups.length, keywords: c.groups.reduce((s, g) => s + g.keywords.length, 0), anzeigen: c.groups.reduce((s, g) => s + g.ads.length, 0),
          ausschluesse: c.negatives.length, letzte_30_tage: c.stats || null }))
      }
      const { setup, ...rest } = co
      return text({ ...rest, stand: co.fetched_ts ? new Date(co.fetched_ts).toISOString() : null, kampagnen: camps })
    }))

    server.registerTool('google_suche', {
      title: 'Google-Suche (Search Console)',
      description: 'Wie die Websites in der normalen Google-Suche abschneiden: Suchanfragen, Klicks, Einblendungen, Position, Seiten. Daten von Google kommen 2 bis 3 Tage verzögert.',
      inputSchema: z.object({ ...scopeArgs, ...periodArgs }),
      annotations: READ_ONLY
    }, tool(async (a) => text(await call('search', query(a)))))

    server.registerTool('chancen', {
      title: 'Chancen und Hinweise',
      description: 'Was sich verbessern lässt: aus den Daten abgeleitete Hinweise zu Anzeigen, Keywords, Website, Formularen und Google-Suche, nach Wichtigkeit, mit geschätztem Nutzen.',
      inputSchema: z.object({ ...scopeArgs, ...periodArgs }),
      annotations: READ_ONLY
    }, tool(async (a) => text(await call('insights', query(a)))))

    server.registerTool('verlauf', {
      title: 'Verlauf über Monate',
      description: 'Monatswerte (Besucher, Anfragen, Werbekosten) und Trends über längere Zeit, um Entwicklungen und Saison zu sehen.',
      inputSchema: z.object({ ...scopeArgs, ...periodArgs }),
      annotations: READ_ONLY
    }, tool(async (a) => {
      const q = query({ tage: 400, ...a })
      const [m, t] = await Promise.all([call('months', q), call('trends', q)])
      return text({ zeitraum: { von: q.from, bis: q.to }, monate: m, trends: t })
    }))

    server.registerTool('abfrage', {
      title: 'Weitere Dashboard-Abfrage',
      description: 'Jede andere lesende Abfrage des Dashboards, für Fälle, die die anderen Werkzeuge nicht abdecken: funnel (Weg zur Anfrage), forms (Formulare), content (Inhalte), when (Wochentage/Uhrzeiten), paths (Klickpfade), journey, simfunnel, gbp (Google-Unternehmensprofil), timeseries, realtime, monitor (Erreichbarkeit), audits und audit (Website-Check, braucht website und optional seite), xray und heat (eine Seite, braucht website und seite; heat auch geraet), before (Anfragen vor Messbeginn), sites-summary (alle Websites im Vergleich). Nur Admin: tracking (Snippet-Status je Website), sync-log (letzte Abrufe von Google), gsc-check (Search Console gegen eigene Zählung).',
      inputSchema: z.object({
        pfad: z.enum(READ_PATHS),
        ...scopeArgs, ...periodArgs,
        seite: z.string().max(300).optional().describe('Seitenpfad wie /kontakt, für audit, xray und heat'),
        geraet: z.enum(['desktop', 'mobile']).optional().describe('Für heat, Standard desktop'),
        filter: z.string().max(2000).optional().describe('Optional: JSON-Liste von [dimension, wert], z. B. [["source","Google Ads"]]')
      }),
      annotations: READ_ONLY
    }, tool(async (a) => text(await call(a.pfad, query(a, { xpage: a.seite, filters: a.filter, device: a.geraet })))))

    server.registerTool('daten_aktualisieren', {
      title: 'Daten neu von Google abrufen',
      description: 'Nur Admin. Holt Daten sofort neu, statt auf den Abruf alle 6 Stunden zu warten: "einrichtung" = Kampagnen-Einrichtung einer Firma aus Google Ads (Status, Budgets, Keywords …), wartet auf das Ergebnis; "zahlen" = Werbe- und Suchzahlen einer Firma der letzten Tage (dauert 20 bis 40 Sekunden; für mehrere Firmen nacheinander aufrufen). Ändert nichts in Google Ads.',
      inputSchema: z.object({
        art: z.enum(['einrichtung', 'zahlen']),
        firma: z.string().max(40).optional().describe('Firmen-ID; ohne = alle Firmen (dauert länger)'),
        tage: z.number().int().min(1).max(30).optional().describe('Für zahlen: wie viele Tage zurück, Standard 3; 30 füllt Lücken des ganzen Monats')
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true }
    }, tool(async (a) => {
      if (a.art === 'einrichtung') {
        const r = await call('ad-setup/refresh', { company: a.firma }, 'POST')
        const errors = (Array.isArray(r) ? r : []).filter((x) => x && x.error)
        return errors.length ? fail('Abruf fehlgeschlagen: ' + JSON.stringify(errors)) : text(r, 'Einrichtung neu abgerufen.')
      }
      if (user.role !== 'admin') return fail('Nur für Admins.')
      // all sites take minutes, longer than a client waits: one company at a time (about 20 to 40 seconds)
      if (!a.firma) return fail('Bitte eine Firma angeben (firma). Alle Firmen auf einmal dauert zu lange; dafür nacheinander je Firma aufrufen.')
      if (!/^[a-z0-9-]{1,40}$/.test(a.firma)) return fail('Unbekannte Firma.')
      const days = a.tage || 3
      const log = await syncAll(env, days, days, a.firma)
      const errors = log.filter((x) => x.error)
      if (!log.length) return fail('Für diese Firma gibt es nichts abzurufen (kein Konto, keine Search Console).')
      return text(log.map((x) => ({ quelle: x.source, website: x.site, zeilen: x.rows, fehler: x.error })), errors.length ? 'Neu abgerufen, mit Fehlern:' : 'Neu abgerufen:')
    }))

    return server
  }

  return createMcpHandler(factory).fetch(request)
}
