# Playbook: a new Docker app for the NAS

Follow this when Simon asks for a new container or app. Read [SYNOLOGY.md](SYNOLOGY.md) first for the platform constraints. HusKassan is the reference implementation; copy its patterns.

## 1. Clarify (use the ask tool, one question at a time)
- What problem does it solve, and who uses it? It's usually Simon and Jennifer, on phones and on the LAN.
- Is it an **existing image** (e.g. a ready-made app from Docker Hub) or a **custom app** we write?
  - **Existing image:** check that it has an `amd64` variant and that its base works on Docker 20.10.3 (Alpine, or glibc older than 2.34; otherwise test it). Then the deliverable is mainly a compose file, an env template, and DSM wizard steps.
  - **Custom app:** continue below.
- Does it need a password? Does it need data from elsewhere, like the spreadsheet screenshots for HusKassan?
- Pick the next free port from the registry in `../AGENTS.md` and add the row.

## 2. Default stack for a custom app
Use the HusKassan stack unless there's a reason not to:

| Layer | Choice | Why |
|---|---|---|
| Runtime | `node:22-alpine` | Small, works on Docker 20.10.3, same toolchain as the workstation |
| Server | Express 4, ES modules | Simple. It also serves the built SPA. |
| DB | `node:sqlite` (built in, Node ≥ 22.13) | No native addons to compile. One file in `/data`. |
| UI | Vue 3 + Vite, plain CSS | Fast, mobile-first, no UI framework weight |
| Charts | Hand-written SVG | Avoids a large charting dependency |

Server essentials (see `HusKassan/server/src/`):
- `GET /api/health` returns `{ok:true}`, without auth.
- An optional `APP_PASSWORD` Basic-auth middleware, compared with `crypto.timingSafeEqual`.
- Migrations as an append-only array, versioned with `PRAGMA user_version`. Run each one in a transaction, and take a pre-migration `VACUUM INTO` backup when upgrading an existing database.
- `backup()` at startup and every 24 h into `/data/backups`, keeping 30.
- JSON export and import endpoints (import takes a backup first).
- An SPA fallback: `app.get('*')` → `index.html`.
- SIGTERM handling that closes the server and the DB.

Client essentials (see `HusKassan/web/src/`):
- An API wrapper that **debounces and merges** writes per entity and flushes on `pagehide`/`visibilitychange`, so input saves automatically with no save button.
- Pure calculation code in its own module (`calc.js`) so it can be tested with plain Node.
- Hash routing (`#/tab/param`), a bottom tab bar under 760 px, and `env(safe-area-inset-*)` padding.
- A PWA manifest plus `apple-touch-icon` PNGs, so it can be added to the home screen.
- Swedish UI strings and `sv-SE` number formatting.

## 3. Files every repo gets (templates below)
```
<App>/
├─ AGENTS.md                      project guide for agents (architecture, domain, verification)
├─ README.md                      for humans: what it is + NAS install (Option A UI, Option B SSH)
├─ Dockerfile
├─ .dockerignore
├─ docker-compose.yml             compose v1 compatible
├─ .env.example                   every setting, commented; .env is git-ignored
├─ .gitignore
├─ build-image.ps1                local amd64 tar build for the DSM UI import
└─ .github/workflows/docker-image.yml   CI: build, smoke-test, tar artifact, ghcr on main
```

### Dockerfile
```dockerfile
FROM node:22-alpine AS web
WORKDIR /web
COPY web/package.json web/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY web/ ./
RUN npm run build

FROM node:22-alpine
RUN apk add --no-cache tzdata
ENV NODE_ENV=production PORT=8080 DATA_DIR=/data TZ=Europe/Stockholm
WORKDIR /app
COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force
COPY server/src ./src
COPY --from=web /web/dist ./public
VOLUME /data
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
  CMD wget -qO- http://127.0.0.1:8080/api/health || exit 1
CMD ["node", "--disable-warning=ExperimentalWarning", "src/index.js"]
```

### .dockerignore
```
**/node_modules
**/dist
data
.env
*.tar
.git
.vscode
README.md
```

### docker-compose.yml
```yaml
version: "3.8"   # kept for docker-compose v1 on DSM 7.1

services:
  <app>:
    build: .
    image: <app>:latest
    container_name: <app>
    restart: unless-stopped
    ports:
      - "${HOST_PORT:-<port>}:8080"
    environment:
      TZ: ${TZ:-Europe/Stockholm}
      APP_PASSWORD: ${APP_PASSWORD:-}
    volumes:
      - ${DATA_PATH:-./data}:/data
```

### .env.example
Document every variable and say where each one goes in the DSM Launch wizard (Environment, Port settings, Volume settings). Note that `.env` must never be committed. In `.gitignore`, use `.env`, `.env.*` and `!.env.example`.

### .gitignore
```
node_modules/
web/dist/
data/
*.db
*.db-shm
*.db-wal
.env
.env.*
!.env.example
*.log
*.tar
.DS_Store
Thumbs.db
@eaDir/
.vscode/
```

### build-image.ps1
```powershell
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$out = Join-Path $PSScriptRoot '<app>-image.tar'
if (Test-Path $out) { Remove-Item $out }
# DS923+ is x86_64; type=docker = classic tar that DSM 7.1's Docker 20.10 can import.
docker buildx build --platform linux/amd64 --provenance=false --sbom=false `
  --tag <app>:latest --output "type=docker,dest=$out" .
if ($LASTEXITCODE -ne 0) { throw 'Build failed' }
Write-Host "Created $out ($([math]::Round((Get-Item $out).Length / 1MB, 1)) MB)" -ForegroundColor Green
```
Document it with forward slashes, because Simon often uses Git Bash: `powershell -ExecutionPolicy Bypass -File ./build-image.ps1`.

### .github/workflows/docker-image.yml
Adapt `HusKassan/.github/workflows/docker-image.yml` for the repository layout, image tag and smoke requests. Always use the startup loop below, even when copying an older workflow.
- Triggers: push to `main`, PRs to `main`, and `workflow_dispatch`. Permissions: `contents: read`, `packages: write`.
- Uses `docker/build-push-action` with `platforms: linux/amd64`, `provenance: false`, `sbom: false`, `outputs: type=docker,dest=…tar`, and the `type=gha` cache.
- Smoke test: `docker load`, run the container with a temp `/data`, poll `/api/health`, fetch `/`, run one real write, and check that the DB file exists.
- `actions/upload-artifact` with `archive: false` (uploads the raw `.tar`), kept 30 days, or 7 for PRs.
- On non-PR events: log in to ghcr and push `ghcr.io/<owner>/<repo>:latest` + `sha-<short>`, rebuilt from cache.
- Check the latest major versions before writing one, e.g. `https://api.github.com/repos/<action>/releases/latest`. When last checked (Sept 2026) they were checkout v7, setup-buildx v4, metadata v6, build-push v7, login v4, upload-artifact v7.
- Lint the workflow: `docker run --rm -v "${PWD}:/repo" -w /repo rhysd/actionlint:latest -color=false`.

### Smoke test startup on every PR

Docker can publish a port before the server listens. During a cold start, a request can be refused, reset (`curl: (56) Recv failure: Connection reset by peer`), or return empty data. With `set -euo pipefail`, a single `curl | jq -e` can exit the step with code 4 when jq receives no JSON. `--retry-connrefused` alone misses resets.

After loading the actual tar, use this Bash pattern on the Linux runner. Adapt the image and port. Use the same container name in the run, trap and inspect commands.

```bash
set -euo pipefail
docker run -d --name smoke -p 127.0.0.1:8080:8080 -v "$RUNNER_TEMP/data:/data" "$IMAGE"
trap 'docker logs smoke || true; docker rm -f smoke || true' EXIT
url=http://127.0.0.1:8080
wait_for_json() {
  local path=$1 predicate=$2 body attempt
  for attempt in {1..30}; do
    if body=$(curl -fsS --connect-timeout 1 --max-time 2 "$url$path") &&
       jq -e "$predicate" <<<"$body" >/dev/null; then
      echo "$path ready on attempt $attempt"
      return 0
    fi
    if [[ $(docker inspect -f '{{.State.Running}}' smoke) != true ]]; then
      echo "::error::Container stopped while waiting for $path"
      return 1
    fi
    sleep 1
  done
  echo "::error::Timed out waiting for $path ($predicate)"
  return 1
}
wait_for_json /api/health '.ok == true'
curl -fsS --max-time 10 "$url/" | grep -F '<div id="app">' >/dev/null
```

Poll additional readiness flags separately when a background service starts later. Keep the actual write outside the loop and verify the mounted database. A retried POST could duplicate data. Check both recovery after a reset and failure when the container exits or the response never becomes ready. Inspect the captured logs for genuine startup failures.

## 4. Verification checklist (before you tell Simon it's done)
- [ ] `npm run build` for the web UI, and the server starts locally against a temp `DATA_DIR`.
- [ ] Pure logic is checked with a throwaway Node script, using his real numbers where they exist.
- [ ] API exercised end to end with PowerShell `Invoke-RestMethod`: create, patch, error codes (400/404/409), export and import.
- [ ] UI checked with the browser tools at **desktop and 390 px width**: screenshots, typing in inputs, persistence after reload.
- [ ] `docker compose up -d --build` works, the container reports `(healthy)`, and data survives `down` then `up`.
- [ ] With `APP_PASSWORD` set: requests without auth get 401, requests with auth get 200, and `/api/health` stays open.
- [ ] The tar from `build-image.ps1` loads and runs on `docker:20.10.3-dind`.
- [ ] `docker/compose:1.28.5 config` validates the compose file.
- [ ] If the schema changed: the upgrade/rollback test from SYNOLOGY.md.
- [ ] Temp containers, images, worktrees, `$env:TEMP` folders and background node processes are cleaned up.

## 5. Handing over
Keep the final message short:
- what was built
- the URL and port
- the exact NAS steps, written for the DSM 7.1 Docker app
- anything Simon needs to decide or do (e.g. fill in an interest rate, set a password)

Don't commit. He reviews and commits on his own branches.
