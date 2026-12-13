# Environment checklist

Two hosts: the API on Render (`deploy/render.yaml`), the Angular build on Vercel
or Netlify (`deploy/vercel.json`, `deploy/netlify.toml`). Locally everything runs
from `backend/.env` and `ng serve`.

## Backend (Render → Environment)

| Variable | Needed | Example | Notes |
| --- | --- | --- | --- |
| `NODE_ENV` | yes | `production` | Turns on secure cookies and refuses to boot without a strong `JWT_SECRET`. |
| `JWT_SECRET` | yes | 48 random bytes | `generateValue: true` in the blueprint. Changing it signs everybody out. |
| `JOBS_TOKEN` | yes | 32 random bytes | Shared secret for `POST /api/v1/jobs/race-reminders`, called by GitHub Actions. |
| `ENABLE_JOBS` | yes | `false` | A free instance sleeps, so the reminder runs from the workflow, not a timer. |
| `DB_HOST` / `DB_PORT` | yes | `db.filess.io` / `3307` | The managed MySQL host and port. |
| `DB_USER` / `DB_PASSWORD` / `DB_NAME` | yes | | From the database provider. |
| `DB_SSL` | usually | `true` | Managed MySQL normally requires TLS. |
| `DB_SSL_CA` | sometimes | `certs/db-ca.pem` | Only when the provider publishes a CA certificate. |
| `DB_SSL_REJECT_UNAUTHORIZED` | sometimes | `false` | When the provider terminates TLS itself. |
| `CORS_ORIGINS` | yes | `https://pole-position.vercel.app` | Exact origin of the site, no trailing slash. Several allowed, comma-separated. |
| `PUBLIC_URL` | yes | `https://pole-position-api.onrender.com` | Used in `/uploads/...` URLs and in the email links. |
| `COOKIE_SECURE` | yes | `true` | The refresh cookie is httpOnly + Secure + SameSite=None in production, which is what makes the split host work. |
| `CLOUDINARY_URL` | yes | `cloudinary://key:secret@cloud` | Without it, pictures go to the instance disk, which Render wipes on every deploy. |
| `SMTP_HOST` / `SMTP_USER` / `SMTP_PASS` | optional | `smtp.resend.com` / `resend` / `re_...` | Only for real reminder emails. |
| `SMTP_PORT` | optional | `2587` on Render | Render's free tier blocks 25/465/587; Resend also listens on 2587 and 2465. |
| `MAIL_FROM` | optional | `Pole Position <onboarding@resend.dev>` | Must be an address the mail account may send as. |
| `MAIL_MODE` | optional | `demo` | `off` sends nothing. Start with `demo` + `MAIL_DEMO_TO`. |
| `MAIL_DEMO_TO` | optional | your own inbox | The only address used in `demo` mode. |

## Frontend (Vercel / Netlify)

| Setting | Value |
| --- | --- |
| Build command | `npm ci && npm run build` |
| Output directory | `dist/formula1-feontend/browser` |
| Node version | 22 |
| API address | `src/app/core/config.ts` → set `PRODUCTION_API = 'https://pole-position-api.onrender.com'` before the build (one line, no other change). |

The socket feed follows the same address (`/socket.io`), so no second variable is
needed.
