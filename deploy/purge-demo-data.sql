-- Remove all sample/demo leads from production
DELETE FROM outreach_logs WHERE business_id IN (
  SELECT id FROM businesses
  WHERE source = 'demo_public'
     OR website ILIKE '%.example%'
     OR email ILIKE '%.example%'
);
DELETE FROM businesses
WHERE source = 'demo_public'
   OR website ILIKE '%.example%'
   OR email ILIKE '%.example%';
