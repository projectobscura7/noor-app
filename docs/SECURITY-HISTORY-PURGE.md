# Security Runbook — Purge the leaked SQLite database from git history

> **Status:** Prepared, not executed. The working tree and remote history are unchanged.
> **Why:** `prisma/prisma/dev.db` was committed in the initial import and deleted in `b0831a6`, but **four blob versions remain reachable** from `main`/`origin/main`. One blob contains a `scrypt$…` password hash and two email addresses (verified by the Nov 2026 audit; values were not printed). The GitHub repo is currently private — this lowers but does not remove the exposure (collaborators, forks, backups, stolen tokens, future visibility changes).
>
> **Owner decision:** run the purge only during a coordinated freeze window, then rotate every secret that ever lived in `.env`.

---

## 0. Preconditions (do not skip)

- [ ] Confirm the repository is **private** and list every collaborator/fork.
- [ ] Announce a freeze: no pushes, merges, or releases during the rewrite.
- [ ] Take a **mirror backup** and store it offline:
      `git clone --mirror https://github.com/projectobscura7/noor-app.git noor-app-backup.git`
- [ ] Confirm the working tree is clean (`git status`), or stash/commit your work.
- [ ] Have the secret-rotation checklist (§4) ready; rotation happens **immediately after** the force-push.
- [ ] Install `git-filter-repo` (`pip install git-filter-repo` or `brew install git-filter-repo`).
- [ ] If the repo has GitHub Actions artifacts, caches, releases, or forks, plan to delete/recreate them (they can retain old commits).

## 1. Rewrite history (recommended: git-filter-repo)

Run against a **fresh mirror clone**, never the working repo:

```bash
git clone --mirror https://github.com/projectobscura7/noor-app.git noor-app-purge.git
cd noor-app-purge.git

# Remove every version of the leaked database from all refs.
git filter-repo --path prisma/prisma/dev.db --invert-paths

# Optional: also catch any other SQLite files that were ever tracked.
git filter-repo --path-glob '*.db' --path-glob '*.sqlite' --invert-paths

# Drop the original remote that filter-repo adds, then re-add the canonical URL.
git remote remove origin
git remote add origin https://github.com/projectobscura7/noor-app.git

# Force-push every branch and tag.
git push --force --all origin
git push --force --tags origin
```

`filter-repo` prints a commit map. Keep it; it is useful if you need to reconcile collaborators' branches.

### Alternative: BFG Repo-Cleaner

```bash
git clone --mirror https://github.com/projectobscura7/noor-app.git noor-app-purge.git
cd noor-app-purge.git
bfg --delete-files 'dev.db'
git reflog expire --expire=now --all
git gc --prune=now --aggressive
git push --force
```

## 2. Verify the purge

```bash
# No database blobs should be reachable from any ref.
git rev-list --objects --all | grep -Ei '\.(db|sqlite)$' && echo "STILL PRESENT" || echo "clean"

# No history entry should mention the file.
git log --all --oneline -- prisma/prisma/dev.db
```

Then verify from a **fresh clone** of the remote (do not trust the local clone):

```bash
git clone https://github.com/projectobscura7/noor-app.git verify-purge
cd verify-purge
git rev-list --objects --all | grep -Ei '\.(db|sqlite)$' || echo "remote clean"
```

## 3. GitHub-specific cleanup

- Old objects can remain cached on GitHub after a force-push. Open a GitHub Support request to **purge cached views and remove unreachable objects** for the repository.
- Delete and recreate forks (forks retain the old history).
- Delete Actions artifacts/caches created before the rewrite; rotate `GITHUB_TOKEN`-scoped deploy keys if any.
- Re-run CI on the rewritten `main` and re-deploy from the new commit SHA.
- Every collaborator must re-clone (or hard-reset to the rewritten `main`); old clones will re-introduce the history on push.

## 4. Secret rotation checklist (do this the same day)

Assume every value in the leaked `.env` is compromised. Rotate and redeploy:

| Secret | Action |
|---|---|
| `NEXTAUTH_SECRET` | Generate a new 32-byte value (`openssl rand -base64 32`). Invalidates all user JWTs. |
| `ADMIN_PASSWORD`, `ADMIN_SECRET` | New random values; bump `ADMIN_TOKEN_VERSION` to revoke all admin sessions. |
| `DATABASE_URL` | Rotate the Postgres role password; update the connection string everywhere. |
| `GOOGLE_CLIENT_ID/SECRET`, `GITHUB_CLIENT_*` | Rotate OAuth client secrets in the provider consoles. |
| `RESEND_API_KEY` | Revoke and reissue; verify the sending domain still passes. |
| `UPSTASH_REDIS_REST_URL/TOKEN` | Rotate the Upstash token; flush or namespace the cache. |
| `SENTRY_AUTH_TOKEN` | Revoke and reissue with the minimum project scope. |
| VPS SSH key / deploy user | Replace the key pair; update the GitHub secret used by `deploy-hostinger.yml`. |
| `BLOB_READ_WRITE_TOKEN` | Rotate the Vercel Blob token if storage was ever configured. |

**Affected user accounts:** the leaked blob contains at least one password hash and two emails. Force a password reset for those addresses (or all users, if you cannot identify them). Revoke all `UserSession` rows:

```sql
UPDATE "UserSession" SET "revokedAt" = NOW() WHERE "revokedAt" IS NULL;
```

Preview the affected rows first with a `SELECT`.

## 5. Prevent recurrence

- [ ] Add **gitleaks** (or trufflehog) to CI on every push/PR, and a pre-commit hook locally.
- [ ] Keep `*.db`, `*.sqlite`, `.env*` (except `.env.example`) in `.gitignore` (already present).
- [ ] Add a CI check that fails if any `*.db`/`*.sqlite` is tracked:
      `git ls-files | grep -Ei '\.(db|sqlite)$' && exit 1 || exit 0`
- [ ] Never store real credentials in `.env.example`; startup validation already rejects placeholders.
- [ ] Review the `create-zip.py` allowlist whenever a new sensitive file is added.

## 6. Rollback

If the rewrite goes wrong, restore the mirror backup and force-push it back. This is why the freeze window and backup are non-negotiable. Rotate secrets regardless — the old values are already exposed.
