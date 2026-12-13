# HTTPS, CORS and cookies across two hosts

The API and the site are on different domains (Render + Vercel/Netlify), so three
things have to line up. All three are configuration, not code changes.

1. **HTTPS everywhere.** Both hosts serve HTTPS by default. Never mix: an HTTPS
   page calling `http://` is blocked by the browser, and a `Secure` cookie is
   dropped on plain HTTP.

2. **CORS with credentials.** The API answers only the origins listed in
   `CORS_ORIGINS`, and it allows credentials, which a wildcard would forbid.
   - `CORS_ORIGINS=https://pole-position.vercel.app` (exact, no trailing slash)
   - Preview deployments get a new URL each time (`pole-position-<hash>.vercel.app`).
     Add the ones you need, or keep previews out of the demo.
   - `http://localhost:4200` may stay in the list for local work.

3. **The refresh cookie.** Login returns a short access token (15 minutes) and an
   httpOnly refresh cookie. In production (`NODE_ENV=production`, `COOKIE_SECURE=true`)
   the cookie is `Secure` and `SameSite=None`, which is exactly what a cross-site
   request needs; `SameSite=Lax` would silently drop it and the user would be
   logged out every 15 minutes.

   Locally the cookie is `SameSite=Lax` over plain HTTP, which is why the local
   setup works without certificates.

4. **Socket.IO.** The browser connects to the same API origin. CORS for the socket
   comes from the same `CORS_ORIGINS` list, so nothing extra to configure.

5. **One-origin alternative.** If the split hosting causes trouble, set
   `SERVE_WEB=1` on Render and deploy the built Angular files with the API: the
   site and the API share an origin, CORS and the cookie become trivial, and
   `PRODUCTION_API` stays empty.
