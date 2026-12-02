-- Brink Dichtungen goes live on dichtungen-brink.de (Dec 2026): rename the site key everywhere,
-- history included. The intake already resolves the old data-domain through the hostname.
UPDATE sites SET domain = 'dichtungen-brink.de', hostnames = 'dichtungen-brink.de,www.dichtungen-brink.de,brinkdichtungenclaud.onepage.me'
  WHERE domain = 'brinkdichtungenclaud.onepage.me';
UPDATE sessions SET site = 'dichtungen-brink.de' WHERE site = 'brinkdichtungenclaud.onepage.me';
UPDATE events SET site = 'dichtungen-brink.de' WHERE site = 'brinkdichtungenclaud.onepage.me';
UPDATE ads_spend SET site = 'dichtungen-brink.de' WHERE site = 'brinkdichtungenclaud.onepage.me';
UPDATE ads_keywords SET site = 'dichtungen-brink.de' WHERE site = 'brinkdichtungenclaud.onepage.me';
UPDATE ads_search_terms SET site = 'dichtungen-brink.de' WHERE site = 'brinkdichtungenclaud.onepage.me';
UPDATE ads_segments SET site = 'dichtungen-brink.de' WHERE site = 'brinkdichtungenclaud.onepage.me';
UPDATE ads_share SET site = 'dichtungen-brink.de' WHERE site = 'brinkdichtungenclaud.onepage.me';
UPDATE search_queries SET site = 'dichtungen-brink.de' WHERE site = 'brinkdichtungenclaud.onepage.me';
UPDATE search_pages SET site = 'dichtungen-brink.de' WHERE site = 'brinkdichtungenclaud.onepage.me';
UPDATE search_queries_g SET site = 'dichtungen-brink.de' WHERE site = 'brinkdichtungenclaud.onepage.me';
UPDATE search_pages_g SET site = 'dichtungen-brink.de' WHERE site = 'brinkdichtungenclaud.onepage.me';
UPDATE gbp_locations SET site = 'dichtungen-brink.de' WHERE site = 'brinkdichtungenclaud.onepage.me';
UPDATE section_names SET site = 'dichtungen-brink.de' WHERE site = 'brinkdichtungenclaud.onepage.me';
UPDATE changelog SET site = 'dichtungen-brink.de' WHERE site = 'brinkdichtungenclaud.onepage.me';
UPDATE monthly_stats SET site = 'dichtungen-brink.de' WHERE site = 'brinkdichtungenclaud.onepage.me';
UPDATE heat_clicks SET site = 'dichtungen-brink.de' WHERE site = 'brinkdichtungenclaud.onepage.me';
UPDATE page_geo SET site = 'dichtungen-brink.de' WHERE site = 'brinkdichtungenclaud.onepage.me';
UPDATE lead_outcomes SET site = 'dichtungen-brink.de' WHERE site = 'brinkdichtungenclaud.onepage.me';
UPDATE op_leads SET site = 'dichtungen-brink.de' WHERE site = 'brinkdichtungenclaud.onepage.me';
UPDATE sync_log SET site = 'dichtungen-brink.de' WHERE site = 'brinkdichtungenclaud.onepage.me';
-- ticked-off opportunities carry the site in their key
UPDATE insight_state SET key = replace(key, '|brinkdichtungenclaud.onepage.me|', '|dichtungen-brink.de|') WHERE key LIKE '%|brinkdichtungenclaud.onepage.me|%';
-- Search Console: URL-prefix property, verified by HTML tag in the Onepage site head
UPDATE sites SET gsc_property = 'https://dichtungen-brink.de/' WHERE domain = 'dichtungen-brink.de' AND gsc_property IS NULL;
