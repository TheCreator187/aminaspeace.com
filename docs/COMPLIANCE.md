# Compliance & data sourcing

## Business leads (automated collection)

This system only ingests **publicly published** business contact information:

- OpenStreetMap community POI tags (name, phone, website, email when tagged)
- Sample records are purged on deploy; production uses live data only
- Optional future adapters: government open-data registries, directories that permit reuse

We **do not**:

- Scrape social media DMs or private profiles
- Collect consumer credit, income, SSN, or bank data via automation
- Buy or use "full contact" consumer lists of questionable provenance
- Bypass `robots.txt` when `SCRAPER_RESPECT_ROBOTS=true`

## Personal loan leads

Personal prospects are captured **only** via `POST /api/v1/inquiries/personal` with explicit checkboxes:

- Privacy policy acknowledgment (required)
- Marketing opt-in (optional)
- TCPA-style consent for calls/texts (optional, required before autodialed contact)

## Outreach obligations (US-focused checklist)

- **CAN-SPAM**: identify sender, physical address, honor unsubscribe within 10 business days
- **TCPA**: prior express written consent before autodialed marketing calls/texts to mobile
- **State privacy laws** (e.g. CCPA/CPRA): honor access/deletion requests; maintain opt-out registry
- **GLBA / FCRA**: do not use scraped data for credit decisions without permissible purpose

Consult qualified counsel for your lending products (SBA, MCA, equipment, real estate, personal).

## Technical controls

- Per-host rate limiting
- Robots.txt checks before website enrichment
- Audit log for searches and form submissions
- `opt_outs` table for suppression
