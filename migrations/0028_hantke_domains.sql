-- Hantke landing pages go live on their own domains (Dec 2026): rename the site keys everywhere,
-- history included, and add the Search Console properties (URL prefix, verified by HTML tag).
UPDATE sites SET domain = 'bautrocknung-hantke.de', hostnames = 'bautrocknung-hantke.de,www.bautrocknung-hantke.de,malerbautrocknungmadewithclaude.onepage.me'
  WHERE domain = 'malerbautrocknungmadewithclaude.onepage.me';
UPDATE sessions SET site = 'bautrocknung-hantke.de' WHERE site = 'malerbautrocknungmadewithclaude.onepage.me';
UPDATE events SET site = 'bautrocknung-hantke.de' WHERE site = 'malerbautrocknungmadewithclaude.onepage.me';
UPDATE ads_spend SET site = 'bautrocknung-hantke.de' WHERE site = 'malerbautrocknungmadewithclaude.onepage.me';
UPDATE ads_keywords SET site = 'bautrocknung-hantke.de' WHERE site = 'malerbautrocknungmadewithclaude.onepage.me';
UPDATE ads_search_terms SET site = 'bautrocknung-hantke.de' WHERE site = 'malerbautrocknungmadewithclaude.onepage.me';
UPDATE ads_segments SET site = 'bautrocknung-hantke.de' WHERE site = 'malerbautrocknungmadewithclaude.onepage.me';
UPDATE ads_share SET site = 'bautrocknung-hantke.de' WHERE site = 'malerbautrocknungmadewithclaude.onepage.me';
UPDATE search_queries SET site = 'bautrocknung-hantke.de' WHERE site = 'malerbautrocknungmadewithclaude.onepage.me';
UPDATE search_pages SET site = 'bautrocknung-hantke.de' WHERE site = 'malerbautrocknungmadewithclaude.onepage.me';
UPDATE search_queries_g SET site = 'bautrocknung-hantke.de' WHERE site = 'malerbautrocknungmadewithclaude.onepage.me';
UPDATE search_pages_g SET site = 'bautrocknung-hantke.de' WHERE site = 'malerbautrocknungmadewithclaude.onepage.me';
UPDATE gbp_locations SET site = 'bautrocknung-hantke.de' WHERE site = 'malerbautrocknungmadewithclaude.onepage.me';
UPDATE section_names SET site = 'bautrocknung-hantke.de' WHERE site = 'malerbautrocknungmadewithclaude.onepage.me';
UPDATE changelog SET site = 'bautrocknung-hantke.de' WHERE site = 'malerbautrocknungmadewithclaude.onepage.me';
UPDATE monthly_stats SET site = 'bautrocknung-hantke.de' WHERE site = 'malerbautrocknungmadewithclaude.onepage.me';
UPDATE heat_clicks SET site = 'bautrocknung-hantke.de' WHERE site = 'malerbautrocknungmadewithclaude.onepage.me';
UPDATE page_geo SET site = 'bautrocknung-hantke.de' WHERE site = 'malerbautrocknungmadewithclaude.onepage.me';
UPDATE lead_outcomes SET site = 'bautrocknung-hantke.de' WHERE site = 'malerbautrocknungmadewithclaude.onepage.me';
UPDATE op_leads SET site = 'bautrocknung-hantke.de' WHERE site = 'malerbautrocknungmadewithclaude.onepage.me';
UPDATE sync_log SET site = 'bautrocknung-hantke.de' WHERE site = 'malerbautrocknungmadewithclaude.onepage.me';
-- ticked-off opportunities carry the site in their key
UPDATE insight_state SET key = replace(key, '|malerbautrocknungmadewithclaude.onepage.me|', '|bautrocknung-hantke.de|') WHERE key LIKE '%|malerbautrocknungmadewithclaude.onepage.me|%';
UPDATE sites SET gsc_property = 'https://bautrocknung-hantke.de/' WHERE domain = 'bautrocknung-hantke.de' AND gsc_property IS NULL;
UPDATE sites SET domain = 'leckortung-hantke.de', hostnames = 'leckortung-hantke.de,www.leckortung-hantke.de,hantkeleckortungmadewithclaude.onepage.me'
  WHERE domain = 'hantkeleckortungmadewithclaude.onepage.me';
UPDATE sessions SET site = 'leckortung-hantke.de' WHERE site = 'hantkeleckortungmadewithclaude.onepage.me';
UPDATE events SET site = 'leckortung-hantke.de' WHERE site = 'hantkeleckortungmadewithclaude.onepage.me';
UPDATE ads_spend SET site = 'leckortung-hantke.de' WHERE site = 'hantkeleckortungmadewithclaude.onepage.me';
UPDATE ads_keywords SET site = 'leckortung-hantke.de' WHERE site = 'hantkeleckortungmadewithclaude.onepage.me';
UPDATE ads_search_terms SET site = 'leckortung-hantke.de' WHERE site = 'hantkeleckortungmadewithclaude.onepage.me';
UPDATE ads_segments SET site = 'leckortung-hantke.de' WHERE site = 'hantkeleckortungmadewithclaude.onepage.me';
UPDATE ads_share SET site = 'leckortung-hantke.de' WHERE site = 'hantkeleckortungmadewithclaude.onepage.me';
UPDATE search_queries SET site = 'leckortung-hantke.de' WHERE site = 'hantkeleckortungmadewithclaude.onepage.me';
UPDATE search_pages SET site = 'leckortung-hantke.de' WHERE site = 'hantkeleckortungmadewithclaude.onepage.me';
UPDATE search_queries_g SET site = 'leckortung-hantke.de' WHERE site = 'hantkeleckortungmadewithclaude.onepage.me';
UPDATE search_pages_g SET site = 'leckortung-hantke.de' WHERE site = 'hantkeleckortungmadewithclaude.onepage.me';
UPDATE gbp_locations SET site = 'leckortung-hantke.de' WHERE site = 'hantkeleckortungmadewithclaude.onepage.me';
UPDATE section_names SET site = 'leckortung-hantke.de' WHERE site = 'hantkeleckortungmadewithclaude.onepage.me';
UPDATE changelog SET site = 'leckortung-hantke.de' WHERE site = 'hantkeleckortungmadewithclaude.onepage.me';
UPDATE monthly_stats SET site = 'leckortung-hantke.de' WHERE site = 'hantkeleckortungmadewithclaude.onepage.me';
UPDATE heat_clicks SET site = 'leckortung-hantke.de' WHERE site = 'hantkeleckortungmadewithclaude.onepage.me';
UPDATE page_geo SET site = 'leckortung-hantke.de' WHERE site = 'hantkeleckortungmadewithclaude.onepage.me';
UPDATE lead_outcomes SET site = 'leckortung-hantke.de' WHERE site = 'hantkeleckortungmadewithclaude.onepage.me';
UPDATE op_leads SET site = 'leckortung-hantke.de' WHERE site = 'hantkeleckortungmadewithclaude.onepage.me';
UPDATE sync_log SET site = 'leckortung-hantke.de' WHERE site = 'hantkeleckortungmadewithclaude.onepage.me';
-- ticked-off opportunities carry the site in their key
UPDATE insight_state SET key = replace(key, '|hantkeleckortungmadewithclaude.onepage.me|', '|leckortung-hantke.de|') WHERE key LIKE '%|hantkeleckortungmadewithclaude.onepage.me|%';
UPDATE sites SET gsc_property = 'https://leckortung-hantke.de/' WHERE domain = 'leckortung-hantke.de' AND gsc_property IS NULL;
