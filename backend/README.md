# Pole Position API

Express with mysql2. This backend adapts the provided Task 2 services to the existing Angular application. The live contract is `openapi.yaml` (Swagger at `/api/docs/`). `docs/task-2-openapi.yaml` is the unmodified Task 2 reference, not the live contract.

Install `sql/01_schema.sql`, `02_seed.sql`, `03_triggers.sql`, `04_app_features.sql`, and `05_task4_upgrade.sql` in that order in a **fresh** database. On an installation that already has data, run only `05_task4_upgrade.sql`: it adds two nullable columns and one table and changes nothing else. The setup scripts are not a migration for another installation. See `../GUIDE-AR.md` for XAMPP/Windows setup or `../README.md` for CLI setup. No secrets or working demo passwords are supplied.

Email is off unless `.env` says otherwise. `MAIL_MODE=off` (the default) sends nothing and only writes the in-app notice; `MAIL_MODE=demo` sends one message per race to `MAIL_DEMO_TO`, a test inbox; `MAIL_MODE=all` sends to every active account once per race and is only for accounts you own. The two actions that can send mail are the 08:00 UTC cron job (needs `ENABLE_JOBS=true`) and the admin dashboard buttons, and both obey `MAIL_MODE`.

Start with `npm ci` and `npm start` in this directory after creating `.env`. Health: `GET http://localhost:4000/api/health`. For a private local admin account, `npm run setup:admin -- your-email@example.com` prints a new password once. Run this command only on a private console.

`npm test` runs two suites that write test rows: `test/integration.cjs` (API, Socket.IO live notice, picture uploads for driver/team/circuit/race/news, background job endpoints) and `test/reminder-email.cjs` (the race reminder email job against a fake SMTP server on 127.0.0.1). Use a disposable, initialized local database only, with `ALLOW_DISPOSABLE_DB=1`, `DB_HOST=127.0.0.1`, and an explicit `DB_PORT`. Do not use your working database.
