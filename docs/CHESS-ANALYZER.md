# Efterdrag | Local post-game chess analysis

**Goal** — Finish a game, open the NAS app, import the PGN or select a synced game, find the decisions that mattered, and try them again before revealing the engine line. Build a personal archive that can answer “Which positions do I keep getting wrong as Black?” without a paid analysis API.

## 1. Paste this into Codex

> Read CHESS-ANALYZER.md, the applicable AGENTS.md files, SYNOLOGY.md and NEW-CONTAINER.md. Inspect the HusKassan reference if present. Implement ChessAnalyzer in the slices in section 9. Start with one local PGN, replay and a real Stockfish search before building network sync. Continue through the remaining stages, documenting commands, tested engine version, sample results and outstanding checks. Use synthetic games and mock HTTP fixtures by default. Keep other apps unchanged. Do not commit, push, publish images, deploy to my NAS or touch live data.

**Proposed app.** Directory `ChessAnalyzer/`, image and container `chess-analyzer`, Swedish display name **Efterdrag**. One Node/Vue/SQLite container with a native Stockfish child process. The browser renders the board. The NAS performs the analysis and saves it so a phone can close mid-job. No engine service, subscription, GPU, external evaluation API, cloud login or LLM is required.

**Scope.** Standard chess, completed games only. Use documented archive endpoints and user-supplied PGNs. Omit current-game feeds, browser overlays, automatic move entry, arbitrary live-position endpoints and screen capture. Build original visuals and labels. Include “Efterdrag är ett fristående projekt utan koppling till Chess.com.” in About and the import screen. Local scores are independent estimates. Do not claim to reproduce proprietary accuracy ratings, move labels or coaching.

## 2. First working experience

1. **Partier** offers **Klistra in PGN**, **Öppna fil** and **Hämta från Chess.com**. Manual import works with no account configured. Show date, colour, result, opponent, rating when available, time control, opening when available and analysis status. A filter for “my games as Black, rapid, last 90 days” should take seconds.
2. **Analys** opens the board at the player’s orientation with move list, first/previous/next/last, flip, arrow keys, a draggable evaluation graph and **Nästa kritiska läge**. Keep White’s perspective fixed on the graph when the board flips. Show mate notation separately. Selecting a move synchronizes every view. Distinguish the position before the move from the resulting one.
3. **Försök igen** shows the position just before a mistake. Hide score, outcome, continuation, arrows and answer until the user attempts a legal move or reveals the answer. Then compare **Ditt drag**, **Ditt nya förslag** and **Motorns förslag** with playable variations. A return button restores the real game. Keep notes and bookmarks.
4. **Statistik** separates time controls, colour, openings, rating bands and date ranges. Always show counts and coverage. **Kö** shows progress by game and position with pause, resume, cancel, reprioritize and retry.
5. On a 390 px phone fit the full board width with slim margins and large navigation buttons below. Move secondary details into tabs. On desktop keep board left, move list and variations right, graph under both. Use a distinct slate and ivory board with properly licensed local pieces, coordinate labels and visible keyboard focus. Support tap-to-move in practice, keyboard input, reduced motion and promotion selection.

## 3. Import games without a paid analysis service

### Manual PGN first

Use [chess.js](https://github.com/jhlywa/chess.js) for standard chess rules, legal moves, SAN and replay. Pin and test a compatible release. Use a PGN-aware reader for multiple games, comments, escaped headers, variations and clock annotations. Preserve the submitted PGN. Replay only the main line for v1. A blank line alone is not a game separator. Never pass raw PGN text to the engine.

Treat PGNs as untrusted text. Bound file size, game count, nesting and plies with documented limits. Import in chunks and provide per-game errors. Validate headers and result token, reject unfinished `*` games and quarantine conflicting results or illegal moves with the failing ply. Some finished games end by resignation, time or agreement on nonterminal boards. Preserve those results. For an ordinary game start from the standard position. For a valid SetUp/FEN pair use that starting board, including side to move and fullmove counter. Exclude unsupported variants explicitly.

For every half-move (ply) store its index, mover, SAN, canonical UCI move with promotion suffix when required, resulting FEN and optional clock data. Keep position 0 as the starting FEN. Validate by replay. A SAN string such as `Qh4#` is display notation. The engine receives `d8h4`.

### Optional automatic history

Ask only for a public Chess.com username. Never request a password, cookies or a paid membership. Provide an explicit first sync, date range and optional daily schedule. Follow the [Published-Data API](https://www.chess.com/news/view/published-data-api), [standalone-app guidance](https://support.chess.com/en/articles/9650547-what-is-the-pubapi-and-how-do-i-use-it) and [manual PGN guide](https://support.chess.com/en/articles/8705305-how-do-i-get-a-pgn-of-my-game).

| Purpose | GET path under `https://api.chess.com` |
| --- | --- |
| Discover available months | `/pub/player/{username}/games/archives` |
| Retrieve a month of finished games and metadata | `/pub/player/{username}/games/{YYYY}/{MM}` |
| Optional bulk PGN download for a month | `/pub/player/{username}/games/{YYYY}/{MM}/pgn` |

1. Trim and validate the username as one path segment, encode it, retain display casing and compare case-insensitively. Parse the returned `archives` list, validate year/month and build requests against the fixed HTTPS origin. Never follow arbitrary supplied links or redirects.
2. Import newest first. Default to the most recent three available months. Offer the entire history explicitly. Use the monthly JSON `games` array for game URL, PGN, player names and ratings, result codes, end time, rated flag, time class, time control, rules and optional opening metadata. The archive `fen` is the final position. Never use it to start replay. Convert epoch seconds exactly once.
3. Run **one HTTP request at a time** across all sync jobs. Send an identifiable User-Agent with optional owner-configured contact. Respect cache lifetimes. Store ETag and Last-Modified by endpoint, use conditional requests, treat 304 as success and persist successful month checkpoints. Revisit the latest two calendar months when present and discover new archive months. Allow a manual rescan for corrections.
4. Handle 404 with a helpful message, stop retrying 410, honour Retry-After on 429 and back off with jitter on transient failure. Bound timeouts and retries. Do not replace good data with an error response. Show last successful sync, newest imported game and per-month outcomes. Newly finished games may appear late. Provide immediate manual PGN import alongside sync.
5. Prefer a normalized Chess.com game URL from the API or PGN Link header as an identity. Preserve live versus daily namespaces. For missing URLs compute a candidate fingerprint from starting position, canonical moves, players, date/time and result. Keep external aliases and merge the same manual and archive game when unambiguous. Never collapse two different URLs just because the moves match. Present uncertain matches for review.
6. Reimporting unchanged games must preserve notes, completed analysis and practice progress. If a main line actually changes, create a revision and invalidate the affected analysis. Keep unsupported games visible with a reason. Do not assume missing clock annotations, opening names, ratings or previously calculated accuracy represent zero.
7. Import history cheaply. Default to analysing **one selected game**. Allow **Analysera senaste 10** or explicitly opt in to an overnight batch with a maximum per night. Never start thousands of searches on initial sync.

## 4. Package a real engine on DSM 7.1

Use the [official Stockfish source](https://github.com/official-stockfish/Stockfish), [build instructions](https://official-stockfish.github.io/docs/stockfish-wiki/Compiling-from-source.html) and [UCI reference](https://official-stockfish.github.io/docs/stockfish-wiki/UCI-Protocol-and-Stockfish-Commands.html).

- Pin a stable release and exact source revision with a verified checksum at implementation time. Record compiler, architecture, engine ID and network identifiers. Avoid floating master builds and workstation-specific CPU flags.
- Build in a dedicated Alpine amd64 Docker stage compatible with the runtime. Install the release’s build prerequisites including a C++ compiler, make and network download tools. Inspect `make help` in `src/`. A conservative starting point is `make net` followed by `make -j2 build ARCH=x86-64` when supported. Verify required NNUE assets and their hashes. Copy the executable and any unembedded networks into the final image. Add required runtime libraries, check with `ldd` and run a real search without networking. Never download weights on app startup.
- Default to one engine process, **Threads 1**, **Hash 64 MiB**, **MultiPV 1**. Hash is only one part of total memory. Benchmark on the actual NAS while another service is active before increasing anything. Use a configurable overnight window, reduced priority where supported and a manual pause switch. Do not infer DS923+ speed from a development PC.
- Include the Stockfish licence, notices, build script, network provenance and access to the exact corresponding source with distributed builds. Follow the [upstream distribution instructions](https://github.com/official-stockfish/Stockfish#terms-of-use). Track all piece artwork, fonts and other dependencies separately.
- Start the engine with Node `spawn` using an explicit executable path and no shell. No arbitrary command endpoints. Generate commands from verified moves, canonical FEN and bounded numeric options. Pipe stdin/stdout, consume stderr separately, buffer incomplete lines and put an upper bound on output. Fail a startup self-test visibly. The archive and replay features should still work when the engine is unavailable.

### Minimal integration test

Send commands in the following order. Wait for `uciok` after `uci`, inspect supported options, and wait for `readyok` after each `isready`. Wait for `bestmove` before starting another search. This is an interactive transcript of inputs, not one write to stdin.

```text
uci
setoption name Threads value 1
setoption name Hash value 64
setoption name MultiPV value 1
isready
ucinewgame
isready
position startpos moves f2f3 e7e5 g2g4
go mate 1
```

Black should find `bestmove d8h4`, which is `Qh4#`. Send `quit` after receiving the result in a one-shot test. In the persistent worker reset between games. On timeout send `stop`, await the final result briefly, then kill and restart a stuck process. Never let a late response complete the next request.

## 5. Turn engine output into a useful review

**Search budgets.** Start with 50,000 nodes per position for a quick pass and 500,000 for selected deeper checks. These are adjustable engineering defaults. Measure 10 representative games and report median/p95 runtime, completed depth, memory high-water mark and CPU impact. A 60-ply game has 61 positions including the start. At the quick setting that is approximately 3.05 million requested nodes before terminal skips or extra checks. Show an ETA only after collecting local timings.

### Position pass

- Reconstruct each position from the original start plus the complete UCI move prefix, including for FEN starts. Repetition history matters. For a game with N plies evaluate positions 0 through N once each, skipping terminal positions with known board outcomes. Use a rule-aware outcome for checkmate, stalemate and verified draws. Do not replace the board score with a timeout or resignation result.
- Use `go nodes 50000` and collect depth, nodes, score type/value, PV and final best move. Retain the deepest usable exact line for the principal variation. An upper or lower bound is not an exact score. If the last line is bounded, use a previous exact line only when its root move matches the final best move. Otherwise mark incomplete or retry. Validate every PV move before displaying SAN.
- Scores from the engine are relative to the root side to move. Store the raw value and normalize to White exactly once. Use a tagged score for centipawns, forced mate, terminal outcome or unavailable. Never coerce mate to a large pawn value or lose the sign of a checkmated side through a zero conversion.

### Loss per decision

For a ply with two exact centipawn scores let `beforeW` and `afterW` be the White-relative values, and `m` be +1 for White or −1 for Black.

```js
const lossCp = Math.max(0, m * (beforeW - afterW))
```

| Mover | Before, White perspective | After, White perspective | Loss |
| --- | ---: | ---: | ---: |
| White | +80 | −120 | 200 cp |
| Black | −80 | +120 | 200 cp |
| Black | +50 | −25 | 0 cp |

Rank the largest swings on **my own moves**. Mark the first pass provisional. Before generating a training position, recheck the best line and the played move from the same pre-move root with the same deeper budget. Use unrestricted `go nodes 500000`, then repeat the position and use `go nodes 500000 searchmoves <playedUci>`. Both scores now have the same mover perspective. Compare directly. If the chosen move already matches the best move, do not manufacture a mistake from depth noise. If results disagree materially, flag uncertainty or omit the puzzle.

Keep forced mate events distinct, such as a missed forced win or allowing mate. Distinguish preserving a forced win in more moves from losing it. A shallow search failing to confirm a mate is inconclusive. Use the verified mate-in-one fixture as a positive case. For a centipawn average show the eligible move count and exclude mates, unknowns and non-exact scores. Never present this as a percentage of human accuracy.

## 6. My own practice deck and statistics

- Start with up to three confirmed positions per game, preferring consequential swings over changes in already decided positions. Include manually bookmarked moments. Deduplicate repeats while retaining links to source games. Skip positions with only one legal move.
- Save position, player colour, original move, verified candidates, analysis version and optional note. Re-evaluate alternative attempts from the same history on demand. Accept a different move within a configurable tolerance, initially 30 cp, of the verified best for nonmate positions. Treat equivalent forced wins separately. If a stronger alternative appears, mark for verification rather than failing the user.
- After an attempted move, reveal the original and suggested lines with a short factual explanation based on validated variations. Examples include a verified material change within a specified line or a forced mate. Do not infer motives or label an unverified tactical theme. Allow personal tags like **Tidsnöd** and **Missad gaffel**.
- A simple review schedule is next day, 3, 7, 14 and 30 days after successive successes. After failure restart at one day. Keep first-try success and hints separate. Persist due dates as Stockholm calendar dates.
- Build an opening explorer grouped by the player’s actual move sequences, optionally labelled by ECO metadata. Show games, W/D/L, score `(wins + 0.5 × draws) / games`, common replies and typical first substantial swing. Keep colour and time control separate. Show sample size and avoid ranking tiny samples as definitive.
- Compare mistakes by move number and low-clock status only when clock evidence supports it. Use the same player’s previous post-move clock to estimate available time at the start of the next turn for simple controls. Flag missing data, special controls and uncertain delays. Never infer actual thinking time just by subtracting opponents’ consecutive clocks.

## 7. Storage, work queue and API

Use SQLite tables for players, games, source aliases, game revisions, plies, sync checkpoints, jobs, analysis runs, position results, notes, practice cards and attempts. Index by game and ply, owner and end time, job state and priority, and practice due date. Use foreign keys. Keep source PGNs and personal notes portable.

- A run key includes game revision, starting position and history, engine build, NNUE identifiers, options, budget and scoring version. Distinguish restricted searches from unrestricted searches. Keep old results labelled and make reanalysis explicit.
- Use one durable SQLite-backed queue. Claim atomically, set a lease, heartbeat it, checkpoint each position and recover expired jobs after restart. Give interactive requests priority at the next search boundary. Pause on demand or at the end of the batch window. Deduplicate active jobs and bound retries. Cancelled or partial runs never count as completed. On shutdown stop the child, save progress and release the lease.
- Use Node for I/O and a separate Stockfish process for calculations. Separate parsing and aggregation from HTTP handlers. Batch large imports so the event loop stays responsive. Store code in `server/src/{imports,engine,queue,db}`, `shared/` and `web/src/`. Make the UCI parser testable with recorded line fragments.

| Route | Contract |
| --- | --- |
| `POST /api/imports/pgn` | Preview or confirm validated games, counts and per-game errors |
| `POST /api/sync`, `GET /api/sync/status` | Queue archive work and show last run with month checkpoints |
| `GET /api/games`, `GET /api/games/:id` | Paginated filters, detail, ordered plies and review state |
| `POST /api/games/:id/analysis` | Queue a known preset for a finished game, return 202 and job ID |
| `GET /api/jobs`, `PATCH /api/jobs/:id` | Progress, pause, resume, cancel, retry or priority |
| `GET /api/games/:id/analysis`, `PATCH /api/games/:id/review` | Versioned position data and explicit mark reviewed |
| `GET /api/practice/due`, `POST /api/practice/:id/attempts` | Spoiler-free prompt and validated answer for a stored position |
| `GET /api/stats`, `GET /api/games/:id/pgn` | Filtered local metrics and original PGN download |
| `GET /api/export`, `POST /api/import` | Full versioned app export and guarded restore, separate from PGN import |

## 8. Home dashboard integration

Expose `GET /api/dashboard/v1/summary` only when `DASHBOARD_READ_TOKEN` is configured. Accept a dedicated read-only bearer token solely on this route, independent of the app’s Basic auth. Never allow this token to retrieve games, change settings or enqueue analysis. The dashboard uses the same value as `CHESS_SUMMARY_TOKEN`. Do not include usernames, opponent names or PGNs.

```json
{
  "schemaVersion": 1,
  "source": "chess-analyzer",
  "asOf": "2026-12-20T14:00:00Z",
  "metrics": { "unreviewedGames": 3, "duePositions": 2 },
  "actionPath": "/#/review"
}
```

Implement `#/review` as the inbox of fully analysed games not yet marked reviewed. Count those games once each. Count due active practice cards through today. Use the snapshot calculation instant for `asOf`. Show the separate archive freshness on the chess screen. The dashboard integration is optional.

## 9. Build and verify in order

- [ ] **One game end to end.** Import the fixture below, replay four plies, run the real engine on position 3, verify mate and persist a review that survives restart. Repeat with networking disabled.
- [ ] **Reliable analysis.** Add queue, exact-score parser, graph, White/Black sign tests, cancellation and restart. Test fragmented output, bound-only lines, forced mate, stalemate, resignation, timeout, underpromotion, en passant, both castlings, FEN starting with Black and repetition history.
- [ ] **Archive sync.** Use mock months with duplicates, a username case change, 304, 404, 410, 429, partial failure, missing PGN and an unsupported variant. Verify retry resumes and no parallel requests occur. Confirm manual and later automatic copies merge without losing notes.
- [ ] **Practice and trends.** Test hidden solutions, different valid answers, outcome-changing errors, daily scheduling, sample counts and review inbox. Verify 3 wins, 2 draws and 5 losses give a 40% score and a 30% win rate.
- [ ] **Household integration.** Test the scoped summary token, browser layouts and zero external requests during analysis. Measure actual batch performance, run the NAS release checks and document remaining hardware verification.

### Synthetic game

```pgn
[Event "Local integration test"]
[Site "Offline"]
[Date "2026.01.01"]
[Round "1"]
[White "FixtureWhite"]
[Black "FixtureBlack"]
[Result "0-1"]

1. f3 e5 2. g4 Qh4# 0-1
```

Expect four plies and five board positions. Before Black’s last move the board has a forced mate in one. After the move the rules library must report checkmate. A second identical import creates zero extra games. This fixture tests correctness, not engine performance.

## 10. NAS implementation and handoff

### Follow the existing platform

- Target Synology DS923+, DSM 7.1.1-42962 Update 9, Docker package 20.10.3, `linux/amd64`, Compose v1.28.5. Read the actual parent port registry and reserve the next free host port. Use different ports for different apps. If unavailable, make `HOST_PORT` configurable and flag the NAS value as unverified. Keep internal port 8080.
- Use `node:22-alpine` with Node 22.13 or later within 22, Express 4 ES modules, `node:sqlite`, Vue 3, Vite, plain CSS and SVG charts. Build the client separately with lockfiles and `npm ci`. Serve the bundle and API in one container with `tzdata`, `TZ=Europe/Stockholm`, `NODE_ENV=production`, `DATA_DIR=/data`. Store instants in UTC. Use Swedish copy and `sv-SE` formatting.
- Use hash routes, mobile tabs below 760 px, safe-area padding, a web manifest and Apple touch icons. Debounce ordinary settings edits per entity, flush on visibility change and page hide, and persist deliberate actions immediately. Preserve in-progress input on a network error. Keep calculation modules pure and exercise them with Node tests.
- Provide public `GET /api/health` returning only `{"ok":true}` and a BusyBox wget health check at `http://127.0.0.1:8080/api/health`. Follow HusKassan’s optional `APP_PASSWORD` Basic auth with timing-safe comparison. Honour the specific route restrictions above. Keep the app LAN-only, recommend trusted HTTPS through DSM reverse proxy for sensitive use and avoid router port forwarding. Keep secrets server-side. Validate mutation origins and inputs. Serve JSON 404 for unmatched API routes before the SPA fallback. Close background workers, HTTP and SQLite on SIGTERM.
- Keep durable state in `/data/chess-analyzer.db`. Use SQLite WAL, bound parameters, foreign keys, transactional append-only migrations and `PRAGMA user_version`. Before upgrading an existing schema use `VACUUM INTO` outside the transaction to create a timestamped pre-migration snapshot. Abort the upgrade if backup fails. Take snapshots on startup and every 24 hours into `/data/backups`. Keep 30 rotating snapshots separately from pre-migration and pre-restore copies.
- Validate a versioned JSON restore before writing, back up first and restore atomically with workers paused. Test on a fresh database. Omit secrets and temporary caches. Exclude data, credentials, test exports, DB sidecars, logs, images and private fixtures from Git and build context. Keep `.env.example` tracked.

### Repository and packaging

Create `AGENTS.md`, `README.md`, `Dockerfile`, `.dockerignore`, `docker-compose.yml`, `.env.example`, `.gitignore`, `build-image.ps1` and `.github/workflows/docker-image.yml` from the NAS playbook. Document every environment setting and the corresponding DSM wizard field. Use Compose `version: "3.8"`, `restart: unless-stopped`, host port mapped to 8080 and `${DATA_PATH:-./data}:/data`. Avoid newer Compose-only keys.

Build a classic Docker tar on the PC. The script must fail on errors and use this command from the project root.

```powershell
docker buildx build --platform linux/amd64 --provenance=false --sbom=false --tag chess-analyzer:latest --output "type=docker,dest=chess-analyzer-image.tar" .
```

Adapt HusKassan’s CI workflow for main, pull requests and manual runs. Check supported action versions. Smoke-test the actual loaded tar with a temporary mount, check health and root, exercise a real write, verify the DB, and upload the raw tar. Follow the playbook’s non-PR GHCR policy. Leave publication to the owner.

Use the [PR startup loop](NEW-CONTAINER.md#smoke-test-startup-on-every-pr) for health and separately for `.engine.ready` in `/api/settings`. A reset on the first fetch must allow another attempt. Run the synthetic PGN write once.

### DSM installation and updates for README

1. On the workstation run `powershell -ExecutionPolicy Bypass -File ./build-image.ps1` or obtain the CI artifact. In File Station create `docker/chess-analyzer/data`.
2. In **Docker → Image → Add → Add From File** import `chess-analyzer-image.tar`. Launch `chess-analyzer:latest`, select bridge networking, name it `chess-analyzer`, enable auto-restart, add the environment settings, map the reserved host TCP port to 8080 and mount `docker/chess-analyzer/data` read/write at `/data`.
3. Check `http://<NAS-IP>:<HOST_PORT>/api/health`, then open the root and save a synthetic record. Restart and confirm persistence before using personal data. Include the data folder in a separate backup such as Hyper Backup. Document optional SSH deployment from the app directory with `sudo docker-compose up -d --build`.
4. Before updating, retain the previous tar and verify a current snapshot. Import the new tar under the same tag. Stop the container, verify the mount, choose **Action → Reset** (or **Clear**) and start. Check the version, existing data and a new write. Preserve the mounted folder throughout.
5. On rollback stop the app and preserve the failed state. Use the previous image against the upgraded copy only after compatibility testing. Otherwise restore a consistent pre-upgrade snapshot as `chess-analyzer.db` in a fresh data folder without stale WAL or SHM files. Mount it with the previous image and verify. Explain any loss of changes after the snapshot.

### Release gate

- [ ] Run clean installs, server tests, a production web build and a local smoke test against a temporary data folder. Use PowerShell `Invoke-RestMethod` for success, 400, 404, 409, export and restore. Check password-protected owner requests give 401 without auth, 200 with valid auth, and health remains public.
- [ ] Test real input, accessibility, browser reload and error states on desktop and at 390 px. Use synthetic data for screenshots. Identify any real-device checks still pending.
- [ ] Verify healthy `docker compose up -d --build`, a real write and persistence across down/up. Validate using `docker/compose:1.28.5 config`, lint CI with actionlint and test the actual tar in a disposable `docker:20.10.3-dind` daemon per SYNOLOGY.md.
- [ ] For an upgrade, seed the previous release, upgrade on the same temporary folder, verify data and the pre-migration snapshot, then test the previous version reading and writing again. On a first release use a prior-schema fixture if available and report untested rollback honestly.
- [ ] Clean up only test resources. Hand over URL, selected port, run commands, checks passed, pending checks, required settings and DSM instructions. Do not commit.
