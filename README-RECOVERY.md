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
For local use, configure the frontend API before building it. In PowerShell, from `frontend`:
```powershell
$env:SECURECODE_API_BASE_URL = "http://localhost:5001/api"
npm run build
npx --yes serve dist -l 4173
```
Keep the backend running on the configured port. CORS allows ports 5173 and 4173 by default.

## Deploy the frontend to Vercel and the backend to Render
The frontend is a preserved production bundle in `frontend/dist`; the original component source is not present. Its build script injects `SECURECODE_API_BASE_URL` at build time without adding credentials to the browser bundle.

1. Push this repository to GitHub and create or select a MongoDB Atlas database.
2. In Render, choose **New → Blueprint**, connect the repository, and apply `render.yaml`.
3. Set `MONGODB_URI` to the Atlas connection string and `CLIENT_URL` to the exact Vercel frontend origin (for example, `https://secure-code-ai-dist.vercel.app`). Render generates `JWT_SECRET`.
4. In Vercel, set the project root to `frontend`. Use `npm run build` as the build command and `dist` as the output directory.
5. Set the Vercel environment variable `SECURECODE_API_BASE_URL` to `https://secure-code-ai-backend.onrender.com/api` for Production and any other deployment environments you use. This is a public API URL, not a secret.
6. In Atlas Network Access, allow connections from Render. Restrict access to Render's outbound IPs when available; otherwise use Atlas's documented public-hosting option.
7. Wait for Render's `/api/health` to report `"database":"connected"`, then open the Vercel deployment.

The Vercel rewrite to Render remains as a same-origin fallback when `SECURECODE_API_BASE_URL` is unset. The Render Blueprint can also serve the frontend itself, using same-origin `/api` requests. Never put secrets in Vercel frontend environment variables or `render.yaml`, and never commit `.env`.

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
