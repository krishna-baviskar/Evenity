# Continue with Google Authentication Architecture & Operations

Evenity integrates **Google Identity Services (GIS)** alongside its existing email/password Argon2id + HS256 JWT authentication architecture while preserving ADR-003 security guarantees and Vercel ESM packaging.

---

## 1. Schema & Migration (`20261213000100_google_oauth_identities`)

File: [migration.sql](../apps/api/prisma/migrations/20261213000100_google_oauth_identities/migration.sql)

Changes (non-destructive, backward compatible):

- **`users`**:
  - `ALTER COLUMN "password_hash" DROP NOT NULL` (permits Google-only customer accounts without a password; `login.ts` explicitly rejects password authentication when `password_hash IS NULL`).
  - `ADD COLUMN IF NOT EXISTS "avatar_url" VARCHAR(500)` (stores validated HTTPS Google profile picture URL when provided).
  - `ADD COLUMN IF NOT EXISTS "disabled_at" TIMESTAMPTZ(3)` (allows disabling accounts cleanly across both Google Sign-In and bearer middleware).
- **`oauth_identities`**:
  - Stores `(id, user_id, provider, provider_subject, created_at, updated_at)`.
  - Enforces unique constraints on `(provider, provider_subject)` and `(user_id, provider)`.
  - Keyed by Google's verified immutable `sub` claim, never by email.
- **`oauth_challenges`**:
  - Stores `(id, provider, nonce_hash, expires_at, consumed_at, created_at)` hashed via SHA-256 (`nonce_hash`), providing atomic single-use CSRF & anti-replay guarantees across stateless Vercel serverless functions.

### Exact Production Migration Command

Do **not** reset Neon (`prisma migrate reset`), delete accounts, or alter prior applied migrations. Once explicitly authorized against Neon:

```bash
npm run db:migrate
```

_(Executes `prisma migrate deploy` inside `apps/api` against `DATABASE_URL`.)_

---

## 2. Environment Variables

| Variable                | Scope                | Purpose                                                                                                                                                                                         |
| ----------------------- | -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GOOGLE_CLIENT_ID`      | Server (`apps/api`)  | Expected `aud` claim verified via `google-auth-library` `OAuth2Client.verifyIdToken`.                                                                                                           |
| `VITE_GOOGLE_CLIENT_ID` | Browser (`apps/web`) | Public OAuth Web Client ID used to initialize `https://accounts.google.com/gsi/client`. When unset, the Google button is omitted cleanly and email/password auth continues working identically. |

No Google Client Secret (`GOOGLE_CLIENT_SECRET`) is used or stored because GIS ID-token popup verification uses public Google JWKS signature validation against `GOOGLE_CLIENT_ID`.

---

## 3. Google Cloud Console Setup

In **Google Cloud Console -> APIs & Services -> Credentials -> OAuth 2.0 Client ID (Web application)**:

1. **Authorized JavaScript origins** (exact origins without trailing slashes):
   - Production: `https://eveniity.vercel.app` (and any approved preview/custom domain)
   - Local development: `http://127.0.0.1:5173` and `http://localhost:5173`
2. **Authorized redirect URIs**:
   - Not required for GIS `ux_mode: 'popup'` ID-token callback mode (keep empty unless also configuring future authorization-code flows).
3. **OAuth consent screen**:
   - Minimal identity scopes only: `openid`, `email`, `profile` (no Drive, Calendar, Gmail, or Contacts scopes).

---

## 4. Vercel Environment Variables & Deployment

1. In the **Vercel project dashboard -> Settings -> Environment Variables**:
   - Add `GOOGLE_CLIENT_ID` (API / All environments)
   - Add `VITE_GOOGLE_CLIENT_ID` (Web build / All environments, same Web Client ID value)
   - Keep existing `DATABASE_URL`, `JWT_SECRET`, `JWT_ISSUER`, `JWT_AUDIENCE`, `JWT_LIFETIME_SECONDS`, and `TMDB_ACCESS_TOKEN`.
2. Preserve root `vercel.json` (`api.entrypoint: "src/index.mts"`, `api.outputDirectory: "."`, `web.outputDirectory: "dist"`, `/api` rewrites).
3. Deploy cleanly after applying the production migration (`npm run db:migrate`):

```bash
git push origin main
```

---

## 5. Verification Checklist

### Local Verification

1. Apply migration to isolated/dev database (`npm run db:migrate`).
2. Start backend & Vite (`npm run dev:api` and `npm run dev:web` cleanly).
3. Confirm `/login` and `/register` render the official **"Continue with Google"** button (`text: 'continue_with'`, `filled_black` / `outline` theme matching Evenity dark/light toggle) without extra API fetches on page mount.
4. Complete Google Sign-In on `/login` or `/register` and inspect PostgreSQL `users` (`password_hash IS NULL`, `role = 'CUSTOMER'`) and `oauth_identities` (`provider = 'GOOGLE'`).
5. Confirm returning sign-in hits the same `user.id`, existing password accounts still work cleanly (`POST /api/auth/login`), and existing `ADMIN` accounts remain blocked from Google linking (`403 ADMIN_GOOGLE_LINK_FORBIDDEN`).

### Production Verification

1. Verify `npm run db:migrate` reports `20261213000100_google_oauth_identities` applied cleanly against Neon `neondb`.
2. Open `https://eveniity.vercel.app/login` and `/register`, verify the GIS popup opens the real Google account selector, creates/restores a customer session on `/events`, preserves bookings under `/bookings`, rejects invalid tokens, and ends the session via `Sign out`.
