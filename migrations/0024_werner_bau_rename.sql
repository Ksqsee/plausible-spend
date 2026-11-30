-- Optional: show Werner Bau as werner-bau.eu in the dashboard by renaming the site key everywhere.
-- Run ONLY after the worker with the hostname fallback in ingest.js (commit "Werner Bau on werner-bau.eu")
-- is deployed; otherwise events from the snippet, which still names wernerbau2026.onepage.me, are dropped.
-- History is kept: every table that stores the site is moved to the new key in one go.
UPDATE sites SET domain = 'werner-bau.eu', hostnames = 'werner-bau.eu,www.werner-bau.eu,wernerbau2026.onepage.me'
  WHERE domain = 'wernerbau2026.onepage.me';
UPDATE sessions SET site = 'werner-bau.eu' WHERE site = 'wernerbau2026.onepage.me';
UPDATE events SET site = 'werner-bau.eu' WHERE site = 'wernerbau2026.onepage.me';
UPDATE ads_spend SET site = 'werner-bau.eu' WHERE site = 'wernerbau2026.onepage.me';
UPDATE ads_keywords SET site = 'werner-bau.eu' WHERE site = 'wernerbau2026.onepage.me';
UPDATE ads_search_terms SET site = 'werner-bau.eu' WHERE site = 'wernerbau2026.onepage.me';
UPDATE ads_segments SET site = 'werner-bau.eu' WHERE site = 'wernerbau2026.onepage.me';
UPDATE ads_share SET site = 'werner-bau.eu' WHERE site = 'wernerbau2026.onepage.me';
UPDATE search_queries SET site = 'werner-bau.eu' WHERE site = 'wernerbau2026.onepage.me';
UPDATE search_pages SET site = 'werner-bau.eu' WHERE site = 'wernerbau2026.onepage.me';
UPDATE search_queries_g SET site = 'werner-bau.eu' WHERE site = 'wernerbau2026.onepage.me';
UPDATE search_pages_g SET site = 'werner-bau.eu' WHERE site = 'wernerbau2026.onepage.me';
UPDATE gbp_locations SET site = 'werner-bau.eu' WHERE site = 'wernerbau2026.onepage.me';
UPDATE section_names SET site = 'werner-bau.eu' WHERE site = 'wernerbau2026.onepage.me';
UPDATE changelog SET site = 'werner-bau.eu' WHERE site = 'wernerbau2026.onepage.me';
UPDATE monthly_stats SET site = 'werner-bau.eu' WHERE site = 'wernerbau2026.onepage.me';
UPDATE heat_clicks SET site = 'werner-bau.eu' WHERE site = 'wernerbau2026.onepage.me';
UPDATE page_geo SET site = 'werner-bau.eu' WHERE site = 'wernerbau2026.onepage.me';
UPDATE lead_outcomes SET site = 'werner-bau.eu' WHERE site = 'wernerbau2026.onepage.me';
UPDATE op_leads SET site = 'werner-bau.eu' WHERE site = 'wernerbau2026.onepage.me';
UPDATE sync_log SET site = 'werner-bau.eu' WHERE site = 'wernerbau2026.onepage.me';
-- ticked-off opportunities carry the site in their key
UPDATE insight_state SET key = replace(key, '|wernerbau2026.onepage.me|', '|werner-bau.eu|') WHERE key LIKE '%|wernerbau2026.onepage.me|%';
-- Search Console: set once the property is added and readable (check /api/gsc-check), e.g.
-- UPDATE sites SET gsc_property = 'sc-domain:werner-bau.eu' WHERE domain = 'werner-bau.eu';
-- or, for a URL-prefix property:
-- UPDATE sites SET gsc_property = 'https://werner-bau.eu/' WHERE domain = 'werner-bau.eu';
