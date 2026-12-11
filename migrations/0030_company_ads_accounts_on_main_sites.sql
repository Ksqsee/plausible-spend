-- The spend sync reads sites.ads_account, the campaign setup reads companies.ads_account. Where a company
-- moved to a new account (Seehafer, J. Werner) or only has the company entry (Gruppenwerk, Mehlig,
-- Werner Bau, Ground Passion), the main site lacked it and its spend was never fetched.
-- Only the main site gets the accounts, so spend is not counted twice. Reading only, nothing is enabled.
UPDATE sites SET ads_account = '344-127-4121,129-654-6325' WHERE domain = 'seehafer-elemente.de';
UPDATE sites SET ads_account = '660-719-2807,223-074-5219' WHERE domain = 'j-werner-geruestbau.de';
UPDATE sites SET ads_account = '652-388-9784' WHERE domain = 'gruppenwerk.de';
UPDATE sites SET ads_account = '226-969-0107' WHERE domain = 'mehlig-gmbh.de';
UPDATE sites SET ads_account = '868-493-5535' WHERE domain = 'werner-bau.eu';
UPDATE sites SET ads_account = '537-881-1021' WHERE domain = 'groundpassion.de';
