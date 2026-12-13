# SecureCode AI — member contribution package

Member: Jyotiranjan
Assigned branch: `feature/jyotiranjan-backend`

## Included files
- `backend/src/server.ts`
- `backend/src/models.ts`
- `backend/src/security.ts`
- `backend/package.json`
- `backend/package-lock.json`
- `backend/tsconfig.json`
- `.gitignore`
- `README-RECOVERY.md`
- `SECURITY-AUDIT.md`
- `skill.md`
- `backend/.env.example`

## Your assigned responsibility
Backend core and database/authentication responsibility: inspect API routes, data models, validation, authentication and error handling; make and test actual improvements. Coordinate server.ts integration with other module owners.

## GitHub workflow
1. Wait until the team leader has created the shared repository and uploaded the agreed starting project to `main`.
2. Clone the shared repository on your own computer.
3. Create your assigned branch: `git switch -c feature/jyotiranjan-backend`
4. Extract this ZIP into the cloned repository root, preserving folder paths. Replace only the files assigned to you.
5. Make genuine code changes, test them, and inspect `git diff`.
6. Stage only your assigned files, commit with your own GitHub identity, and push your branch.
7. Open a Pull Request from your branch into `main`, describe the actual changes, and request review.

Example:
```bash
git status
git add backend/src/server.ts backend/src/models.ts backend/src/security.ts
git diff --cached
git commit -m "Describe the actual work completed"
git push -u origin feature/jyotiranjan-backend
```

## Important
- This ZIP is a division of existing project files; it is not proof that new work has already been completed.
- Make and test real changes before committing. Do not submit unchanged files as if they were new contributions.
- Never upload `.env`, passwords, API keys, database credentials, `node_modules`, or private keys.
- Rotate credentials that may have been exposed in the original archive.
- Coordinate edits to shared files such as `backend/src/server.ts` with the backend owner.
