-- Hantke switched to the new Google Ads account on 4 Dec 2026 (old campaigns paused). Both accounts are read
-- and merged; only maler-hantke.de gets them so spend is not counted twice (the new account also runs
-- the Bautrocknung and Leckortung landing pages).
UPDATE sites SET ads_account = '913-818-3446,493-713-5791' WHERE domain = 'maler-hantke.de';
