# OpenACH (admin-only)

[OpenACH](https://openach.com/) is open-source ACH origination software, run as a Docker container beside the CRM API.

## Access control

- Only **admin** users see **OpenACH** in the sidebar.
- Admins click **Launch in workspace** → API sets a signed `openach_admin` cookie.
- Nginx `auth_request` blocks `/openach/` for everyone else.

## First-time server setup

```bash
./deploy/setup-openach.sh
```

This pulls `openach/openach:latest`, starts the container on `127.0.0.1:8082`, enables `OPENACH_ENABLED=true` in `.env`, and merges nginx rules.

## Local development

```bash
docker compose up -d openach
# In .env: OPENACH_ENABLED=true
npm run dev
```

Grant access from `/admin/openach` while logged in as admin.

## Data

Persistent files live in `deploy/openach/config/` and `deploy/openach/runtime/` (back these up before upgrades).
