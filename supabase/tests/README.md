# Database tests

`flows.sql` exercises the real migrations and RLS rules with plain Postgres (16 or newer, with the contrib extensions).
`shim.sql` stands in for the Supabase `auth` and `storage` schemas and roles (including `service_role`, which the payment tests use). Storage is a minimal policy-test shim; it does not upload files.

```bash
createdb portal_test
psql -d portal_test -f supabase/tests/shim.sql
for f in supabase/migrations/*.sql; do psql -v ON_ERROR_STOP=1 -d portal_test -f "$f"; done
psql -d portal_test -f supabase/tests/flows.sql 2>&1 | grep -E "PASS|FAIL"
```

Every line should say PASS. The shim is for testing only. Never run it against a Supabase project.

**Important:** `flows.sql` is a psql test harness, not a standalone Supabase SQL Editor script. It uses psql meta-commands such as `\set` and psql variables such as `:s1`. Do not paste it into the hosted SQL editor. If you use Supabase CLI's local database, enter this directory and run the same scratch-database commands through `psql` (or use a local PostgreSQL database). Replace the migration loop only if your shell is PowerShell:

```powershell
Get-ChildItem supabase/migrations/*.sql | Sort-Object Name | ForEach-Object { psql -v ON_ERROR_STOP=1 -d portal_test -f $_.FullName }
psql -d portal_test -f supabase/tests/flows.sql 2>&1 | Select-String 'PASS|FAIL'
```
