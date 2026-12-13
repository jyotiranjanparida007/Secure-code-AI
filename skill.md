# SecureCode AI Project Skill

## Purpose

Use this guide when developing, debugging, testing, or hardening the existing SecureCode AI application. Preserve existing API contracts, frontend behavior, and database data. Make focused changes and verify them before reporting success.

## Project layout

- `backend/src/server.ts`: Express API routes, middleware, startup, and MongoDB connection.
- `backend/src/security.ts`: JWT generation and authentication/authorization middleware.
- `backend/src/firewall.ts`: application-layer request firewall and security event reporting.
- `backend/src/models.ts`: Mongoose models and indexes.
- `frontend/dist/index.html`: production frontend entrypoint served by the included instructions.
- `frontend/dist/assets/`: compiled frontend and custom runtime assets. The original frontend source is not included in this recovery.

When changing frontend behavior, verify which entrypoint is actually served. Do not assume edits to `frontend/index.html` affect the production site in `frontend/dist`.

## Authentication workflow

- Login is `POST /api/auth/login`; the backend signs the JWT using the backend-only `JWT_SECRET`.
- The frontend stores the returned token as `securecode-token` in local storage and sends it as `Authorization: Bearer <token>` for protected API requests.
- Analyze requests go to `POST /api/scans/analyze` and require that bearer token.
- JWTs use the backend issuer and audience configuration, include token version `2`, and expire after one hour.
- There is no refresh-token endpoint. On an authentication `401`, clear the stale token and require the user to sign in again; do not silently mint a token or bypass verification.
- Never put `JWT_SECRET`, MongoDB credentials, or AI provider keys in frontend code or logs.

## Security and compatibility

- Keep authorization decisions server-side. Scope user-owned project and scan queries by the authenticated owner; admin routes require server-verified admin role.
- Keep Zod validation and ownership checks on sensitive API operations. Do not sanitize code snippets that are submitted for security analysis.
- Preserve the existing API paths and response shapes unless the task explicitly requires a change.
- Do not add a dependency or alter MongoDB schemas without a demonstrated need.
- Treat `.env` as sensitive; use `.env.example` for documentation. Never print secret values.
- Avoid raising JWT lifetime to mask stale-token or header bugs.

## Run and verify

From `backend/`:

```sh
npm run typecheck
npm run build
npm audit --omit=dev
npm start
```

The backend requires `MONGODB_URI` and a `JWT_SECRET` of at least 32 characters. The frontend production build is served from `frontend/dist` on port `4173`; the API defaults to port `5001`.

For authentication changes, verify the full path with a fresh test account:

1. Register or log in and confirm a token is returned.
2. Confirm frontend login stores the token and the protected request sends it as a bearer token.
3. Call `/api/scans/analyze` with that token and verify a successful response.
4. Verify missing, expired, revoked, or unsupported-version tokens are rejected and return the user to sign-in.
5. Remove any temporary test account and scan data created during verification.

Report only tests that were actually run, and distinguish unavailable checks (such as external deployment configuration) from passing checks.
