# SecureCode AI — recovered project

This archive was recovered from the ZIP you provided. The original ZIP was missing its central directory, but its file data could be recovered. The frontend's compiled production build is present; its original React/Vite source files are not included in the archive. The compiled build is customized through small standalone assets linked from both HTML entry points, including the Ivory + Sage theme, greeting override, notification center, and live security monitor. The backend TypeScript source is present.

## Requirements
- Node.js 20 or newer
- MongoDB connection string (MongoDB Atlas or local MongoDB)

## 1. Configure backend
```bash
cd backend
npm install
```
Copy `.env.example` to `.env`, then fill in:
- `MONGODB_URI`: your MongoDB connection string
- `JWT_SECRET`: a random secret of at least 32 characters
- `AI_API_KEY`: optional; AI summaries and suggested fixes need a valid provider key

Do not share `.env` or upload it to GitHub.
Required environment variables are `MONGODB_URI` and `JWT_SECRET`. `JWT_SECRET` must be at least 32 characters. Authentication is limited to 30 requests per IP every 15 minutes by default; adjust `AUTH_RATE_LIMIT` and `AUTH_RATE_WINDOW_MS` in `backend/.env.example` if needed. Optional firewall settings are documented there as well. If `NODE_ENV=production`, set `TRUST_PROXY=1` only when the application is behind an explicitly trusted reverse proxy.

## 2. Start backend
In `backend`:
```bash
npm run dev
```
Expected message: `SecureCode API listening on 5001`.
Check `http://localhost:5001/api/health`. The database field must say `connected`.

## 3. Start frontend
Open a second terminal from the `frontend` folder:
```bash
npx --yes serve dist -l 4173
```
Open `http://localhost:4173`.
For local use, the compiled frontend calls the API at `http://localhost:5001`; keep the backend running. CORS allows ports 5173 and 4173 by default.

## Deploy the full app to Render
The repository includes a Render Blueprint in `render.yaml`. It builds the backend and bundled frontend together, then serves both from one Render web service. The production build rewrites the frontend's baked-in localhost API references to same-origin URLs.

1. Push this repository to GitHub and create or select a MongoDB Atlas database.
2. In Render, choose **New → Blueprint**, connect the repository, and apply `render.yaml`.
3. When prompted, set `MONGODB_URI` to the Atlas connection string. Render generates `JWT_SECRET`.
4. In Atlas Network Access, allow connections from Render. Restrict access to Render's outbound IPs when available; otherwise use Atlas's documented public-hosting option.
5. Wait for the Render health check at `/api/health` to pass, then open the service URL.

Do not set `CLIENT_URL` for this single-origin deployment. Set it only when you intentionally host the frontend on a separate domain. Never put secrets in `render.yaml` or commit `.env`.

## 4. Backend checks
```bash
cd backend
npm run typecheck
npm run build
```

## Important notes
- The app is not a literal network firewall and cannot guarantee that nobody can break an application. It includes application-layer request checks, rate limiting, Helmet headers, authentication, and code-pattern scanning. Keep dependencies updated and deploy behind a properly configured reverse proxy/WAF.
- AI review requires a valid `AI_API_KEY`; deterministic pattern scanning still works without it.
- The ZIP you originally supplied contained a populated `.env` with credentials. Those credentials have been excluded from this recovered archive. Rotate the MongoDB database password and AI provider key before using the project again, because the original archive exposed them.
- The frontend source directory was absent from the supplied archive. The production build has been preserved and its navigation animation enhanced, but the original React components cannot be edited without the missing source.
