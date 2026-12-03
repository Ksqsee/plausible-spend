-- Brink switched to the new Google Ads account on 3 Dec 2026. The old account keeps its history,
-- the new one adds to it (the sync fetches both and merges the rows). Only tischlerei-brink.de gets
-- the account, so spend is not counted twice for the company (the account also runs dichtungen-brink.de).
UPDATE sites SET ads_account = '570-032-2907,418-312-7833' WHERE domain = 'tischlerei-brink.de';
