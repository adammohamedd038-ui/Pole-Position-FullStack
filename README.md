# Pole Position

Formula 1 website: an Angular front end, an Express API and a MySQL database, with
pictures on Cloudinary, live notifications over Socket.IO and a reminder job for
the next race.

| Piece | Where |
| --- | --- |
| Live site | https://REPLACE-WITH-YOUR-VERCEL-APP.vercel.app |
| Live API | https://REPLACE-WITH-YOUR-RENDER-SERVICE.onrender.com/api/health |
| API description (Swagger UI) | https://REPLACE-WITH-YOUR-RENDER-SERVICE.onrender.com/api/docs |
| Repository | https://github.com/REPLACE-WITH-YOUR-USER/pole-position |

## Architecture

```
Browser
  Angular app: Home, Drivers, Teams, Races, Circuits, News, Favorites, Admin
      |  fetch /api/v1/...  (Bearer access token, 15 min)
      |  Socket.IO /socket.io  (live notices)
      v
Express API (backend/src)
  app.js ..................... helmet, CORS, rate limit, static /uploads, Swagger
  platform/session.js ........ login, refresh cookie (httpOnly), roles
  platform/angular-api.js .... every route the pages call, incl. picture upload
  platform/live-features.js .. live notices, next-race reminder job
  platform/storage.js ........ Cloudinary when CLOUDINARY_URL is set, else /uploads
  platform/mailer.js ......... SMTP (Resend, Brevo, any account), off by default
  platform/jobs-api.js ....... POST /api/v1/jobs/* guarded by JOBS_TOKEN
      |
      v
MySQL 8 / MariaDB 10.6: 17 tables + race_reminder_log (sql/01..05)
      ^
      |  POST /api/v1/jobs/race-reminders (daily, x-jobs-token)
GitHub Actions (.github/workflows/reminders.yml)
```

## What each part does

- **Catalogue**: drivers, teams, circuits, races, results and standings, with
  server-side pagination, search, filters and a season selector.
- **Accounts**: register, log in, three roles (`super_admin`, `staff`, `user`),
  hashed passwords (bcrypt), rotating refresh tokens.
- **News, comments, likes and favourites** live in MySQL, not in the browser.
- **Pictures**: `POST /api/v1/<kind>/<id>/image` for drivers, teams, circuits and
  races, and `POST /api/v1/news` for posts. Cloudinary when configured, the local
  `backend/uploads` folder otherwise.
- **Live notices**: publishing a post emits a Socket.IO event and the browser
  shows it immediately.
- **Reminder job**: picks the next race on the calendar (the soonest race today or
  later), posts a notice and emails the recipients `MAIL_MODE` allows. It never
  repeats the same race for the same account.

## Run it locally

Requirements: Node 22, MySQL 8 or MariaDB 10.6 (XAMPP is fine), and a terminal.

```sh
# 1. database (creates pole_position from sql/01..05)
cd backend
npm install
#    either with mysql on your PATH:
#      npm run db:setup
#    or in phpMyAdmin: import backend/sql/01..05 in order
npm run demo:accounts      # gives the three demo accounts a known password

# 2. API on http://localhost:4000
npm start

# 3. site on http://localhost:4200 (second terminal, project root)
npm install
npm start
```

The API reads `backend/.env`. Copy `backend/.env.example` to `backend/.env` and fill
what you need. Everything optional is off by default: no mail leaves the machine,
pictures stay on disk.

### Demo accounts

`npm run demo:accounts` sets these on the three seeded accounts:

| Role | Email | Password |
| --- | --- | --- |
| Administrator | `admin@pole.test` | `Admin123!` |
| Staff | `staff@pole.test` | `Staff123!` |
| User | `user@pole.test` | `User1234!` |

Change them before putting the project online. For a real admin with a generated
password, `npm run setup:admin -- you@example.com`.

## Tests

```sh
npm test                      # Angular: 23 tests (vitest)
npm run build                 # production build, also validates the templates

cd backend
npm test                      # integration + reminder email, no MySQL reset
npm run test:api              # 31 API tests (Jest + Supertest) on pole_position_test
npm run test:all              # both backend suites
```

The API suite needs a MySQL server; it builds `pole_position_test` from
`sql/01..05` by itself and never touches `pole_position`. Point it elsewhere with
`TEST_DB_HOST`, `TEST_DB_PORT`, `TEST_DB_USER`, `TEST_DB_PASSWORD`.

CI (`.github/workflows/ci.yml`) runs the Angular build and tests, then both backend
suites against a MySQL 8 service container, on every push to `main` and on every
pull request.

## Deploy

- API: Render (`deploy/render.yaml`), free plan, health check `/api/health`.
- Site: Vercel or Netlify (`deploy/vercel.json`, `deploy/netlify.toml`).
- Variables: `deploy/ENV-CHECKLIST.md`.
- HTTPS, CORS and the refresh cookie across two hosts: `deploy/HTTPS-AND-CORS.md`.
- Reminder emails: GitHub Actions (`.github/workflows/reminders.yml`) calls the API
  once a day, because a free instance sleeps and cannot run a timer.

Set the API address once before the frontend build: `src/app/core/config.ts` →
`PRODUCTION_API`.

## Documentation

- `GUIDE-AR.md`: Windows and XAMPP setup in Arabic.
- `TASK5-CHECKLIST-AR.md`: what is left for you to do (accounts, GitHub, report, demo).
- `backend/openapi.yaml`: the API contract, also served at `/api/docs`.

## Security notes

- Passwords: bcrypt (cost 12), never logged. Refresh tokens are stored hashed.
- Every SQL statement is a prepared statement; the API cannot be injected.
- `helmet`, a rate limit on `/api/v1` and a tighter one on login.
- Pictures are limited to 2 MB and to PNG, JPEG, GIF or WEBP.
- Nothing is emailed until `MAIL_MODE` is set on purpose, and `demo` sends only to
  one inbox.
