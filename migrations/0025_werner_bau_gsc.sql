-- Werner Bau: Search Console property for the new domain (URL-prefix, verified by HTML tag in the Onepage site head).
UPDATE sites SET gsc_property = 'https://werner-bau.eu/' WHERE domain = 'werner-bau.eu' AND gsc_property IS NULL;
