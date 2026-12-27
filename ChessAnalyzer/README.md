# Efterdrag · ChessAnalyzer

A self-hosted archive for **finished standard chess games** in Swedish and English. Choose **EN** or **SV** in the header to change languages. The browser remembers the choice. Player names, notes, original game tags and notation stay intact. Vue renders the board. A native Stockfish 19 process on the server analyses saved games even after the browser closes. SQLite stores original PGNs, move histories, runs, reviews, notes and practice schedules.

[Verification and limitations](VERIFICATION.md) · [Engine and asset provenance](NOTICES.md) · [Synthetic PGN](tests/mate.pgn)

## First use

1. Open **Partier**. Choose **Spara och öppna provparti** to create a four-ply example and start a local analysis when the engine is ready. Alternatively, use **Importera → Klistra in PGN** or **Öppna fil**. Preview the import and confirm the valid games. No account is needed.
2. Select a game, check **Min färg** and choose **Analysera**. The first pass uses 50,000 nodes per position by default. Choose 500,000 for a deeper pass. Reanalysis creates a new run. The selector below the graph retains previous versions. Use the arrow keys, Home, End, buttons or graph to change positions. The graph stays White-relative. Orange dots represent mate.
3. **Lägen** ranks provisional swings for the selected colour. Confirmed positions and bookmarks appear in **Träna**. To avoid spoilers, go straight to **Träna** before reading any analysis. Tap a piece and destination, choose a promotion when needed or type SAN or UCI. Compare the three lines after the attempt. Click their moves to play them through. **Noteringar** saves position notes and tags automatically.
4. **Att granska** or `#/review` lists finished analyses until explicitly reviewed. **Kö** manages jobs, including pause, prioritisation, cancellation and retry. A global pause takes effect after the current step. The explicit batch buttons select up to ten recent games or up to 100 for overnight work. Defaults are 01–06 Stockholm time and three games per night. Change these in **Inställningar**.
5. The local profile **fabrikanten** starts with sync off. Under **Spelare**, add friends by public username. Choose **Synka** and start a fetch explicitly, or enable a daily fetch after 04 Stockholm time. The import defaults to the three newest available archive months. A range, whole history and rescan are available. No analysis starts on sync. Check **Kö** for month status and **Importera** for skipped games. Delayed games can be pasted immediately.
6. In **Partier** and **Statistik**, choose a player, then **Som svart**, **Rapid** and **90 dagar**. All-player aggregates use White’s perspective. Score counts a draw as half a point. Review opening sequences, ratings, opponent results, clock coverage, move numbers and sample sizes. Statistics use the newest completed run on the current revision. First-pass losses are local estimates.
7. For a local round robin, give each finished PGN the same unique `Event` and its `Round`. Under **Statistik → Turneringstabell**, choose that event for standings and round links. Ties use Sonneborn–Berger, then name for display. Different tournaments with the same Event value share a table. No pairing, registration or live play is implemented.

Efterdrag är ett fristående projekt utan koppling till Chess.com.

## Openings and practice

Open **Öppningar / Openings** on desktop or in the phone navigation. To practise with a synthetic game, import [mate.pgn](tests/mate.pgn), analyse it, enter **FixtureWhite** in **My games** and press **Show**. No account connection is needed.

- **My games** defaults to the current player or fabrikanten. Select a friend under **Players** or type a PGN player name. Filter by colour and time control. The trainer checks the latest 150 matching games, using the newest completed run on each current revision, standard starts and moves 1–10 outside the endgame. Each opening shows how many analysed games had at least one inaccuracy, mistake or blunder. Positions rank by repeat misses, then severity. The example uses the worst miss, preferring a deep comparison at equal severity.
- **Start training** opens the board before a miss. Tap a piece and destination or choose **Reveal answer**. Compare the original move and Stockfish's saved choice with the arrows and playback controls. A different try may also be good. This drill checks the exact saved choice and grades only the original game. The score counts first tries in this selection, including reveals as unsolved. For fresh engine evaluation of alternatives and scheduled practice, use **Practice** on confirmed cards.
- **Play your past self** uses up to 150 matching games in the opposing colour, including unanalysed games. The archive plays the most frequent response from that position. Each game gets one vote, with the most recent occurrence breaking ties. For example, choose **As Black** against FixtureWhite, play the e-pawn two squares and watch White repeat the g-pawn move. A new position or the end of move 10 stops the replies. Undo or take over both sides.
- **Guide** provides 39 short lessons with tips and 3,865 named lines, including openings and defences. Search by name, ECO code or sequence, for example `Najdorf`, `B90` or `e4 c5`. The **Advanced** filter selects longer lines of at least 14 half-moves. A named line can include a trap or mistake. A game report links to the matching reference sequence, which may reach the same position in a different order.
- Pick White, Black or both. Follow highlighted squares and plain-language prompts, then try **Play from memory**. Hints show the next move. Completing a line records it in this browser. The language and completed lines are device preferences outside the server backup. Personal drills leave the existing XP and repetition schedule alone.
- **Self-play** starts from the initial position or a board under study. Play both sides with legal moves, undo, flip and restart. Free play remains in the browser, without saving a game or sending a position to the engine.

The opening catalogue ships with the app. To regenerate it, put the original `a.tsv` through `e.tsv` from the [pinned CC0 release](NOTICES.md#opening-catalogue) in `.local/eco`. Run `node build-openings.js` from `server`. This checks the file digests and replays every line. Keep `shared/eco.json` and `shared/eco-positions.json` together in row order. Only the name and move list catalogue loads in the browser when opening the trainer.

## Estimated playing level

In the game report select either player and expand **Playing level**. This optional comparison uses local rating tags. It has no official standing or external calibration. Small or narrow archives, different player pools, unequal positions and short games limit what it can tell you.

1. Use a completed analysis with the normal start and known time control. For each colour, skip known opening positions and first-pass scores outside ±5 pawns. A position needs an exact centipawn score and a best move. Count the engine choice as zero cost. For other moves cap the loss at 200 centipawns and divide by 200. Track the fraction losing at least 80 centipawns. Allowing forced mate counts as a major error with maximum cost, without converting mate to centipawns. Skip other non-comparable scores.
2. Compare with up to 150 recent other games of the same speed, import source, engine and node budget. Use current completed analyses, discard duplicate histories and explicitly unrated games, and require recorded ratings from 100 to 4000. Exclude the selected player's own results.
3. Keep the closest example for each distinct player. The absolute differences in mean cost and major-error fraction must sum to at most 0.20. Both sides of the comparison need at least eight eligible moves. Show the median rating of the nearest 8–11 players rounded to 50, plus their middle-half range. If there are too few examples the report explains the gap. This heuristic can change as more games are analysed.

## Visual review

Open an analysed game and choose **Visa mitt första drag**. Use **Nästa eget drag** to skip the opponent's turns or pick a numbered tile in **Mina drag**. The arrow shows the move just played. Flip the board without changing the player being evaluated. **Min färg** changes whose moves the strip follows.

- Select **Ditt drag** and **Motorns val** to compare paths from the same board. When they agree, one path is enough. **Spela upp** follows a line with descriptions in the selected language. Use the arrow buttons to step through it, jump to a highlighted capture, promotion or check, and press **Stäng variant** to return. The move list and evaluation graph remain anchored to the real game.
- **Första analys** compares successive White-relative positions from the mover's perspective. **Fördjupa draget** queues two searches from the same position with the full move history, each at 500,000 nodes. The second search allows only the played move. **Djupkontroll** uses the saved pair, including pairs already computed during analysis. A comparison leaves the training schedule unchanged.
- The symbol beside the piece shows the grade. Follow the arrow to see where it moved. Where available, **Visa på brädet** jumps to a fork, a forced reply, a capture without an immediate legal recapture or mate in the first four half-moves of the selected line. Fork highlights cover pawn or knight attacks on at least two kings, queens or rooks. Scores estimate the position. A change of one pawn need not mean a pawn was captured.
- **Motordata** keeps the precise evaluation, depth, node count and notation available. For spoiler-free play start in **Träna**. Visual playback there unlocks only after an attempt or an explicit reveal.

## Move grades and training

Try **Importera → Klistra in PGN → Damoffret** for a queen sacrifice or **Öppningsfällan** for a longer opening. Both buttons fill the form with synthetic PGNs. Preview, confirm the import, open the game and choose **Analysera** to see a report. Confirmed examples count in the archive like any imported game.

**Partirapport** opens with an analysed game. On a phone the tally appears first. Select either player and tap a grade. When several moves qualify, tap the grade counter to cycle through them. **Alla betyg** reopens the report. One primary grade per assessed move keeps the totals additive. The longest streak counts consecutive moves by the selected player graded good or higher, including book. Unfinished analysis shows coverage. Old runs work without a new search.

| Grade | Local rule |
| --- | --- |
| Briljant !! | Stockfish chooses a non-capturing knight, bishop, rook or queen move. The best line captures the piece immediately on its destination. Both evaluations show forced mate for the mover. This intentionally narrow rule misses other creative sacrifices. |
| Bäst ★ | Engine choice or immediate checkmate, unless a more specific grade applies. |
| Utmärkt ! | Another winning mate line or at most 10 centipawns lost. |
| Bra ✓ | Loss of 11–30 centipawns. |
| Inexakt ?! | Loss of 31–79 centipawns. |
| Misstag ? | Loss of 80–199 centipawns. |
| Blunder ?? | Loss of at least 200 centipawns or allowing a forced mate that the engine choice avoids. |
| Bokdrag | A known prefix in the local guide or catalogue, or a named position reached by transposition from the standard start. Requires a matching engine choice or at most 30 centipawns lost in a pawn evaluation. |
| Övrigt | Includes draws on the board, unavoidable mate and inconclusive evaluations. Excluded from the good-move ratio. Missing evaluations wait for analysis. |

These are Efterdrag estimates. A complete deep comparison takes precedence and may change the grade. **Statistik → Dragprofil** uses the latest completed analysis per current game revision with the selected filters. Choose **fabrikanten** or a friend for that player's games on both sides. All-player totals use White. Tap a grade to open its most recent example. **Träningsfokus** selects the phase with the most mistakes and blunders, breaking ties by rate. Opening covers moves 1–10. Endgame takes priority when the combined non-pawn material excluding kings is at most 14 points (3 for each minor piece, 5 for rooks, 9 for queens).

- **Dragduellen** offers up to five shuffled mistakes or blunders from the selected side of a completed analysis. Preview two choices, pick one and explore the replies, then revisit the positions from the round results. The score belongs to that round only. It never schedules a search, awards XP or updates practice intervals.
- **Träna** has a daily goal of attempting one position without revealing the answer. The first conclusive attempt per card per Stockholm day earns 10 XP for a pass or 2 for a miss. A reveal first blocks points for the card that day. Uncertain attempts do not count. The streak survives until a full day is missed. Every 50 XP earns a level. The archive and practice screen show the last seven days. XP belongs to the shared local archive and is reconstructed from attempts after restore. Player filters only affect game metrics.

## Local Docker

From the repository root, using Docker Desktop with Linux containers enabled, run

```powershell
Set-Location ChessAnalyzer
docker compose up -d --build
docker compose ps
Invoke-RestMethod http://localhost:8095/api/health
# Stop and retain ./data
docker compose down
```

Open [http://localhost:8095](http://localhost:8095). First builds need access to the pinned source, network and dependency registries. Once built, replay, search, training, backups and statistics work offline. To use different settings copy `.env.example` to `.env` before starting. The default published port is reachable from the LAN. Use only a trusted LAN and choose an owner password before storing private data.

## Local development and tests

Use Node 22.13+ within 22, npm, Chrome and an absolute Stockfish executable path. The image includes its own engine. On Windows the official universal release can be prepared from the app directory as follows.

```powershell
New-Item -ItemType Directory -Force .local | Out-Null
Invoke-WebRequest https://github.com/official-stockfish/Stockfish/releases/download/sf_19/stockfish-windows-x86-64-universal.zip -OutFile .local/sf.zip
if ((Get-FileHash .local/sf.zip).Hash -ne '3c8bf1f9ea66a09350a40df4f632288285ac206d99f33ab5842c408fc30b48a7') { throw 'Checksum mismatch' }
tar.exe -xf .local/sf.zip -C .local
$env:STOCKFISH_PATH = (Resolve-Path .local/stockfish/stockfish-windows-x86-64-universal.exe).Path
Set-Location server
npm ci
npm test
node --no-experimental-fetch --test test/first.test.js
node bench.js
Set-Location ../web
npm ci
npm run build
node --test tests/guide.test.js
npm run journey
Set-Location ..
powershell -ExecutionPolicy Bypass -File ./tests/smoke.ps1
$env:DATA_DIR = Join-Path $PWD '.local/dev-data'
node server/src/index.js
```

Open [http://127.0.0.1:8080](http://127.0.0.1:8080) for this last command. With no executable, the archive remains usable and a warning appears. Real-engine Node tests skip unless STOCKFISH_PATH is set. The browser journey uses Playwright Core with installed Chrome by default. Set `CHROME_CHANNEL=msedge` for Edge. Screenshots are written to ignored `.local/screens`. For Vite development run `npm run dev` from web with the server running on its local default port and set APP_ORIGIN on the server to the Vite origin for browser mutations.

## DSM 7.1.1 on DS923+

The provisional port is **8095**. No shared parent registry was available. Confirm that TCP port is unused on the NAS, or change only the host port. No port forwarding. For sensitive access use trusted HTTPS in **Control Panel → Login Portal → Advanced → Reverse Proxy**, and VPN for remote access. Basic auth by itself does not encrypt traffic.

### Option A · Docker app

1. From ChessAnalyzer run `powershell -ExecutionPolicy Bypass -File ./build-image.ps1` on the PC, or download the raw CI artifact. In File Station create `docker/chess-analyzer/data`.
2. Open **Docker → Image → Add → Add From File** and select `chess-analyzer-image.tar`. Launch `chess-analyzer:latest` with **bridge** networking. Name it `chess-analyzer` and enable auto-restart. Use the wizard settings below.
3. Check `http://<NAS-IP>:8095/api/health` for `{"ok":true}`. Open the root, verify the engine indicator, save the synthetic example, add a note, restart and verify persistence before importing personal data. Include the data folder in a separate backup such as Hyper Backup.

| Setting | Default | DSM field and meaning |
| --- | --- | --- |
| HOST_PORT | 8095 | Port settings, local TCP to container TCP 8080. Compose interpolation only. |
| DATA_PATH | ./data | Volume settings → Add Folder, `docker/chess-analyzer/data` read/write at `/data`. Compose interpolation only. |
| TZ | Europe/Stockholm | Advanced settings → Environment. Scheduling uses Stockholm calendar days. |
| APP_PASSWORD | empty | Environment. Optional shared Basic password with any username. Empty permits LAN access without a password. |
| APP_ORIGIN | empty | Environment. Exact browser origin including scheme and nonstandard port, no trailing slash, for a reverse proxy. Default matches the request protocol and Host. |
| DASHBOARD_READ_TOKEN | empty | Environment. Dedicated strong random read secret. Leave empty to disable summary. |
| SYNC_CONTACT | empty | Environment. Optional contact included in the archive request User-Agent. |
| NODE_ENV | production | Environment, supplied by image. Uses all interfaces in the container. |
| PORT | 8080 | Environment, leave the image default. |
| DATA_DIR | /data | Environment, leave the image default for the mount. |
| STOCKFISH_PATH | /usr/local/bin/stockfish | Environment, supplied by image. Absolute executable for native development. |

The optional Hemma integration expects CHESS_SUMMARY_TOKEN to match DASHBOARD_READ_TOKEN. Configure CHESS_INTERNAL_ORIGIN to reach the app from Hemma and CHESS_BROWSER_URL to the browser-facing root. Only `GET /api/dashboard/v1/summary` accepts the read bearer. It returns counts, timestamp and `/#/review`. No change to Hemma is required here.

### Option B · SSH

Copy the app directory to `/volume1/docker/chess-analyzer`. From there run `sudo cp .env.example .env` on first setup, edit `.env` privately, then run `sudo docker-compose up -d --build`. Compose 1.28 uses the hyphen. The UI tar path avoids compiling on the NAS.

### Update, export and rollback

- Keep the previous image tar and verify a current snapshot. Import the new tar under the same tag. Stop the container, verify the mounted path and choose **Action → Reset** (or **Clear**), then start it. Check the version in Settings, the previous records and a new test write. Preserve the mount.
- SQLite lives at `/data/chess-analyzer.db`. Startup and 24-hour snapshots use VACUUM INTO under `/data/backups`. Retention keeps the last 30 regular snapshots. Pre-migration and pre-restore copies are separate. A failed pre-migration backup aborts the upgrade.
- Use **Inställningar → Säkerhetskopia** for the versioned JSON export, or the game page for individual PGN. Keep exports private. To replace the archive, pause the queue, wait for the current step, select the JSON and enter `ÅTERSTÄLL`. The app validates it in an empty database, snapshots current data and replaces it atomically. Credentials, HTTP caches and transient sync jobs are excluded. Imported unfinished analysis jobs are paused. Check daily sync settings after restore.
- To roll back, stop the app and preserve the failed state. Only use a previous image against an upgraded copy after compatibility testing. Otherwise copy a verified pre-upgrade snapshot as `chess-analyzer.db` into a **fresh** data folder with no stale WAL or SHM files. Mount it with the older image and verify reads and writes. Changes since that snapshot require reconciliation.

## Boundaries and maintenance

- Require White, Black, Result and a matching completed main-line result. SetUp 1 requires FEN. Import limits are 4 MiB of PGN, 200 games, 16 variation levels and 600 plies per game. Header values are limited to 2,048 characters. JSON restore has a 256 MiB request cap. Manual import retains the original PGN for each revision. URL-less ambiguous matches are flagged for inspection. Keep original files when resolving uncertain matches.
- One worker, Threads 1, Hash 64 MiB, MultiPV 1. Analysis checkpoints at search boundaries. Pause or cancel from the queue. Training compares unrestricted and restricted searches at 500,000 nodes. The default tolerance is 30 cp. Inconclusive alternatives retain the current schedule. Success intervals are 1, 3, 7, 14 and 30 Stockholm days. Hints and first attempts are counted separately.
- CI lives at `../.github/workflows/docker-image.yml`. It builds the classic tar, tests the loaded image, and uploads a raw artifact for 30 days or 7 on PRs. **Pushes to main and manual runs also publish to GHCR** under the non-PR policy. Review repository permissions before enabling those events. No CI run is needed for local use.
