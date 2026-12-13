# Database CA certificate

Most local MySQL installs (XAMPP, MySQL on 3307) do not use TLS, so this folder
stays empty and `DB_SSL=false`.

A managed MySQL (Filess, PlanetScale, Aiven, a cloud MySQL) may require TLS and
may publish a CA certificate:

1. Download the provider's CA certificate and save it here, for example
   `backend/certs/db-ca.pem`.
2. In `backend/.env`:
   ```
   DB_SSL=true
   DB_SSL_CA=certs/db-ca.pem
   DB_SSL_REJECT_UNAUTHORIZED=true
   ```
   The path is read relative to the folder the backend runs in (`backend/`).
3. If the provider terminates TLS with its own certificate instead of publishing
   a CA, leave `DB_SSL_CA` empty and set `DB_SSL_REJECT_UNAUTHORIZED=false`.

Keep the certificate out of Git if the provider considers it private; the file
is only read at startup, so a wrong path fails the first database query, not the
boot.
