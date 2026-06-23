# Prequalification CRM inbox

Location on Pure Capital server:

```
/var/www/Pure-Finance/submissions/prequalification/
├── index.jsonl       # one JSON line per lead; CRM sets processed: true after import
├── _ingest.log
└── leads/{submission_id}/
    ├── lead.json
    ├── crm.json
    └── files/
```

aminaspeace.com API reads this via Docker mount:

- `/data/pure-finance-submissions/prequalification` (read/write for index.jsonl)

Setup on server:

```bash
sudo bash /var/www/Pure-Finance/setup-prequal-inbox.sh
# or from repo after sync:
sudo bash ~/apps/aminaspeace/deploy/setup-prequal-inbox.sh /var/www/Pure-Finance
```
