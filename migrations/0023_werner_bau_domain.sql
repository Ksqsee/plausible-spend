-- Werner Bau moved from wernerbau2026.onepage.me to werner-bau.eu (Nov 2026).
-- The snippet on the new domain still says data-domain="wernerbau2026.onepage.me"; the event intake only
-- accepts hostnames listed here, so without this line every visit on werner-bau.eu is dropped.
-- Safe to run at any time and more than once.
UPDATE sites
SET hostnames = 'werner-bau.eu,www.werner-bau.eu,wernerbau2026.onepage.me'
WHERE domain = 'wernerbau2026.onepage.me';
