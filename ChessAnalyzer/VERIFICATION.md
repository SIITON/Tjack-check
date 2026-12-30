# Verification · ChessAnalyzer

## Interactive coach, game reports and endgames · 30 December 2026

Used synthetic games, mock HTTP fixtures, an isolated Chrome profile and disposable databases. No account sync, private archives, hosted workflow, publication or NAS access. See [Playing the coach](README.md#playing-the-coach) and [Endgame trainer](README.md#endgame-trainer).

### Engine, scoring and replay

- On Windows with Node 22.23.3 and Stockfish 19 (`nn-1a298aa575a0.nnue`), ran `node --no-experimental-fetch --test test/first.test.js` in `server`. Stockfish found `d8h4` (`Qh4#`) at 31 nodes. `node --test "test/*.test.js"` passed all 43 tests with no skips. From the app directory `./tests/smoke.ps1` passed against a temporary loopback server, including authentication, 400/404/409 responses, notes, export and restore.
- Checked the worker call count to confirm that the selected opponent waits for acceptance. Covered stale and duplicate decisions, invalid moves and saved lines, reload, retry, XP, and withholding opponent grades until the result. In one run `1.g4` cost 1.57 pawns and was graded a mistake. The board showed how `...d5` opens the c8 bishop's attack on the undefended pawn on g4. In **Queen sacrifice**, `Qg8+ Rxg8 Nf7#` gave the human one Brilliant and one Best. The opponent had a separate tally.
- Replayed all nine endgame lessons and restored their credits independently of opening mastery. In `8/k1P5/2K5/8/8/8/8/8 w - - 0 1` promoting to a queen stalemates. `c8=R Ka6 Ra8#` wins. Guided completion gave 3 XP, then perfect recall added 9. In a separate coach game, reconsidering the queen and choosing the rook earned 0 XP for that assisted turn and 3 for the final mate. Spot-checked teaching positions with 60,000-node searches. The coach shows short examples from its own bounded searches. They are not tablebase proofs.

### Browser

- In `web`, `node --test tests/guide.test.js` passed 6/6 including reverse movement, castling, en passant, promotion and explanations in English and Swedish. `node node_modules/vite/bin/vite.js build` succeeded with Vite 6.4.6.
- `node tests/journey.js` captured 74 views in Chrome across 1440, 1280, 390 and 320 px widths. All passed horizontal overflow and automated axe WCAG A/AA checks. No external browser requests or page errors. Tested mouse drag, touch-emulated play as Black, engine movement over 200 ms, reduced motion without travel, board colours, the win bar, pause across reload, keep and retry, both players' grade filters, score chart replay, promotions, endgame XP and both languages. Screenshots are in ignored `.local/screens`.

### Container and previous saves

- `.local/actionlint.exe -color=false ../.github/workflows/docker-image.yml` passed. Validated the Compose file with `Get-Content -Raw -LiteralPath docker-compose.yml | docker run --rm --network none -i docker/compose:1.28.5 -f - -p chessprobe config --quiet`.
- From `ChessAnalyzer`, `docker buildx build --platform linux/amd64 --provenance=false --sbom=false --tag chess-analyzer:latest --output "type=docker,dest=.local/chess-analyzer-v14.tar" .` produced a classic Docker tar of 221,306,880 bytes. SHA-256 `2abd7728b9ce1db0760db591584a6731689f30fb9dd496eab5d8e451c21275f5`.
- Loaded the tar with `docker load` in a disposable offline `docker:20.10.3-dind` daemon. Ran `node /app/tests/container-probe.mjs initial`, `docker restart app` and `node /app/tests/container-probe.mjs restart`. Both probes passed on Alpine Node 22.24.0 with Stockfish 19. The pending queen promotion survived with zero committed turns, a blunder warning and the `c7c8r` alternative. The mate report retained one Best. The fixture held 2 opening XP, 15 endgame XP, three coach games and one reviewed archive game. All 43 server tests passed again with no skips inside the loaded image.
- On a separate disposable volume, ran `node /app/tests/coach-upgrade.mjs seed` with the v1.3 image, `node /app/tests/coach-upgrade.mjs upgrade` with v1.4 and `node /app/tests/coach-upgrade.mjs rollback` with v1.3. Verified an older mate report, a retry followed by an accepted move, and reopening and resigning that standard game in v1.3. SQLite and portable backups remain at version 2. Keep a pre-upgrade snapshot for rollback because v1.3 cannot interpret new lesson IDs or pending decisions.

**Still to check** are physical touch devices, screen readers, large private archives and performance on the NAS. Host Compose down/up was not repeated. The restart tests used the isolated daemon to leave host tags and ports alone.

## Daily challenges, opening mastery and coach games · 28 December 2026

Used synthetic games, mock archive HTTP fixtures, an isolated Chrome profile and disposable databases. No account sync, real game history, hosted workflow, publication or NAS access. See the [usage and scoring guide](README.md#daily-challenges-and-mastery).

- Windows Node 22.23.3, native Stockfish 19 with `nn-1a298aa575a0.nnue`. In `server`, `node --no-experimental-fetch --test test/first.test.js` found `d8h4` (`Qh4#`) at 31 nodes. `node --test "test/*.test.js"` passed 41/41 with no skips. From the app directory `./tests/smoke.ps1` passed against a disposable loopback process, including authentication, duplicate handling, export, restore and the pre-restore snapshot.
- Tested all six coach settings. Stockfish advertised a 1320–3190 Elo range. The full-strength evaluation after `e4` was identical across the settings. Every reply was legal. Checked both orientations, mate, a repetition draw, stale tabs, queue priority, shutdown and returning to unrestricted analysis. A hint yielded 0 XP. In the **Queen sacrifice** exercise, `Qg8+` earned Brilliant and 3 XP, `Rxg8` followed and `Nf7#` won the game. The coach response withheld the mating move until the human played it.
- Daily tests checked the three-position limit, Stockholm midnight, pinned revisions, the first attempt per position, reveals, duplicate requests, the coach XP cap and independent archive counts. Tested upgrading a v1 database, reading a v1 backup, replaying v2 games on restore and rejecting invalid training records. A guided `e4 e5` as both colours earned 3 XP. Perfect recall of the same line added 9. Reviewing an already scored daily challenge awarded 0.
- In `web`, `node --test tests/guide.test.js` passed 4/4. Built with `node node_modules/vite/bin/vite.js build` and ran `node tests/journey.js` with Chrome. All 64 captured views passed the horizontal overflow and axe WCAG A/AA checks across 1440, 1280, 390 and 320 px widths. No external browser requests or page errors. Covered the personal challenge, mastery retry, pinned review link, guided and memory play, phone preview, both sides, win bar persistence, grading, hint, resignation, resuming a game, retrying a miss and reviewing with the engine unavailable. Screenshots remain in ignored `.local/screens`.
- From `ChessAnalyzer`, `docker buildx build --platform linux/amd64 --provenance=false --sbom=false --tag chess-analyzer:latest --output "type=docker,dest=.local/chess-analyzer-v13.tar" .` produced 221,287,936 bytes. SHA-256 `2bdc631a1caf26e3e124ddff89d3fb6a7ae2dd245fc1462a6aaa004616b39149`.

- Loaded this exact tar with `docker load` in a disposable, offline `docker:20.10.3-dind` daemon. Ran `node /app/tests/container-probe.mjs initial`, restarted the app, then ran `node /app/tests/container-probe.mjs restart`. Both passed on Alpine Node 22.24.0 with Stockfish 19. The database retained one reviewed archive game and two separate coach games, including a mate and a game in progress as Black. The fixture retained 2 opening XP and 3 endgame XP. All 41 server tests passed inside the loaded image. The temporary daemon was removed.

Outstanding checks include physical phones and screen readers, large private archives, and response times on the target NAS. The 600 and 1000 presets mix random moves into the lowest supported level. No level is calibrated against human results. The win bar describes the engine's position estimate. Mastery is a practice metric across the shared local learner profile.

## Opening trainer, playing level and English · 27 December 2026

All player and game data used here was synthetic. Tests used local disposable storage, mock player HTTP responses and an isolated browser. No private games, hosted Actions run, publication or NAS deployment were involved. The schema and portable backup format are unchanged.

- In `server`, `node build-openings.js` verified the checksums of the five [CC0 tables](NOTICES.md#opening-catalogue) and replayed all 3,865 lines to 3,865 distinct position keys. The position index stays on the server. The separate opening page bundle was about 61 kB gzipped in the Linux build.
- Windows Node 22.23.3, Stockfish 19 with `nn-1a298aa575a0.nnue`. In `server`, `node --no-experimental-fetch --test test/first.test.js` found `d8h4` (`Qh4#`) in the four-ply fixture. `node --test "test/*.test.js"` passed 24/24. From the app directory `./tests/smoke.ps1` passed against a disposable loopback process, including authentication, duplicate handling, backup and restore.
- The trainer recognised Barnes Opening, Fool's Mate (A00). The first drill for FixtureWhite was the blunder on White's second move. After the attempt the saved deep search suggested moving the knight from b1 to c3. Against that player's recorded replies, playing Black's e-pawn to e5 brought back White's g4. Trying e6 after undoing stopped the replay because the fixture had no such position.
- Ten generated games with controlled engine scores produced one repeated miss in ten visits. Eight comparable opponents produced a rounded level of 1,850 in the test. Removing one eligible opponent suppressed the estimate. The browser test separately injects a mock performance response to check the numeric layout and colour switch. This example does not measure a real player's rating or validate the heuristic against an external population.
- In `web`, `node --test tests/guide.test.js` passed 3/3 including playback in both languages and the translated tips and grades. Ran `node node_modules/vite/bin/vite.js build` and `node tests/journey.js` with Chrome. All 50 views passed horizontal overflow and axe WCAG A/AA checks at 1440, 1280, 390 or 320 px. No page errors or outside browser requests. Covered personal drills, reveals and first attempts, replaying archive replies, free play, a Najdorf line as Black, both colours, hints, memory mode, progress, language persistence and switching during a lesson.
- In `ChessAnalyzer`, `docker buildx build --platform linux/amd64 --provenance=false --sbom=false --tag chess-analyzer:latest --output "type=docker,dest=.local/chess-analyzer-v12.tar" .` produced 221,254,144 bytes. SHA-256 `06a3a45b80466a4f125d142446a9586dbff69c3803b9ae7bc8a67c7ab4b55121`.

- In an isolated Docker 20.10.3 daemon with networking disabled, `docker load` accepted the same tar. `node /app/tests/container-probe.mjs initial` and the `restart` probe after a container restart both passed on Alpine Node 22.24.0 with Stockfish 19. These probes include the database, mate, named opening, personal blunder, recorded replies and missing-time-control fallback. All 24 server tests passed inside the loaded image. The disposable daemon was removed.

Outstanding checks include physical touch devices, screen readers, speed on a large archive and the target NAS, and independent validation of the local playing-level estimate. The sample thresholds and distance measure are heuristics. The advanced filter measures line length. Opening names can also describe traps or inferior moves.

## Move grades and training · 27 December 2026

All tests used synthetic games and disposable storage. No account sync, publication, deployment or hosted workflow run. The updated artifact is separate from the prior release.

- Windows Node 22.23.3 with Stockfish 19 and `nn-1a298aa575a0.nnue`. In server, `node --test "test/*.test.js"` passed 21/21, including the 39 legal opening lines, both colours, partial counts, restricted comparisons, restore, per-card XP, reveals, streaks and the Stockholm DST boundary. `node --no-experimental-fetch --test test/first.test.js` passed independently. The [PowerShell smoke test](tests/smoke.ps1) passed against a disposable loopback process.
- In web, `node --test tests/guide.test.js` passed 2/2. Built with `node node_modules/vite/bin/vite.js build` and ran `node tests/journey.js` with Chrome. 28 views across 1440, 1280, 390 and 320 px widths passed the page-width and axe WCAG A/AA checks. No external browser requests or page errors. Tested side switching, cycling grades, two-choice practice and results, XP after a legal attempt, both example games and opening a grade from filtered statistics. Screenshots in `.local/screens` stay out of Git.
- At 50,000 nodes, **Damoffret** from `5r1k/6pp/7N/8/2Q5/8/8/K7 w - - 0 1` produced `Qg8+ Rxg8 Nf7#`. White received one Briljant and one Bäst. **Öppningsfällan** produced two Bokdrag, two Bra and three Bäst for White in this run. The four-ply fixture's second White move was a Blunder for allowing mate. Search results can vary by build and budget.
- Built from ChessAnalyzer with `docker buildx build --platform linux/amd64 --provenance=false --sbom=false --tag chess-analyzer:latest --output "type=docker,dest=.local/chess-analyzer-v11.tar" .`. The new tar is 221,086,720 bytes, SHA-256 `82acc811a2d9da9d8b4c36cfe246d8d40a6a3b43a8ff3018b0689b77a9230a54`.

- Loaded this exact tar with `docker load` in a disposable, offline `docker:20.10.3-dind` daemon. Ran `node /app/tests/container-probe.mjs initial`, restarted the app and repeated with `restart`. Health, root, PGN write, DB, Stockfish 19, review state, grade totals, blunder location and progress passed on Alpine Node 22.24.0. All 21 server tests passed again in the loaded image with networking disabled. The disposable daemon was removed.

Outstanding checks include physical phones, screen readers and performance on a large private archive. The opening guide has limited coverage, and the sacrifice rule deliberately covers a small subset of excellent tactical moves. No database or portable export format change was needed.

## Earlier builds

Local checks on 23–24 December 2026, Europe/Stockholm. All games were synthetic. All player HTTP requests were mocked. The release tag, source, weights and development dependencies were downloaded from their public distributors. No personal archive, shared data volume or NAS was accessed.

## Follow-up · PR startup and visual review

- The first health request in the reported PR failed with curl 56, followed by pipeline exit 4. Added the [reusable startup pattern](../docs/NEW-CONTAINER.md#smoke-test-startup-on-every-pr) to both the app and shared NAS playbooks. `bash ChessAnalyzer/tests/readiness.sh` from repository root with jq exercises the workflow helper directly. It recovers after simulated reset, refusal, empty, false and partial responses, and expects failures for timeout and container exit. `actionlint -color=false .github/workflows/docker-image.yml` passed.
- Built the updated tar with `powershell -ExecutionPolicy Bypass -File ./build-image.ps1` in ChessAnalyzer. The new local tar is 221,071,360 bytes, SHA-256 `b271445ace0e823a260c94771e4a97d0fb3b298accbe6675d7cbcad4b4f2b0ce`. Ran the workflow's Bash smoke block locally with Docker Desktop, a disposable mount and the synthetic PGN. Curl returned 52 (empty reply) on attempt one, health succeeded on attempt two, the write and database check passed, and engine readiness and offline self-test passed. No hosted Actions run was dispatched. The Docker 20.10.3 run below covered the earlier tar.
- `node --test "test/*.test.js"` in server passed 17 tests with Stockfish 19, including two-search persistence, deduplication, colour signs, uncertainty, mate, draw and board orientation. From web, `node --test tests/guide.test.js` passed with branches, promotion, mate and castling. The production build and `node tests/journey.js` passed in Chrome. All 14 captured states passed the automated accessibility checks with zero external browser requests. The journey tested deep comparison, both arrows after a board flip, playing the actual line through mate, moving through the alternative, note persistence and hidden practice solutions.

The remainder records the initial implementation and its original artifact.

## Results in implementation order

| Slice | Evidence |
| --- | --- |
| 1 · Local PGN | Before implementing sync, ran `node --no-experimental-fetch --test test/first.test.js` and `node --test test/first.test.js` from server. Four plies, five positions, one game after a duplicate import. Closed and reopened the SQLite file and recovered the review and note. Repeated with the final container disconnected from networking. |
| 2 · Engine and queue | Tested fragmented output, bound-only lines, rejected illegal PV, both sign conventions, mate, stalemate, resignation, timeout result, hung engine timeout, underpromotion, en passant, both castlings, Black-to-move FEN with fullmove 17, repetition, unavailable engine, priority, pause, cancellation, retried job and expired lease recovery. |
| 3 · Archive | Fixture responses cover case changes, duplicate monthly games, different live/daily IDs, 304, 404, 410, 429 with Retry-After, cache lifetime, 503 interruption and retry at the failed month, absent PGN, unsupported rules and hostile paths. Peak concurrent mock requests was one. Merging preserved notes. Correcting a main line retained its old revision. |
| 4 · Practice and trends | Verified a prompt with no answer fields, illegal move rejection, a played move allowing mate, the suggested move, a different legal move via a restricted job, hint, first attempt, tolerance, uncertainty, equivalent forced wins, date rollover, review count, score and group coverage. Three wins, two draws and five losses produce 40% score and 30% win rate. Synthetic standings, shared participants and missing ratings checked. |
| 5 · Integration | Summary disabled without secret and restricted to a dedicated bearer otherwise. Owner auth, foreign origin rejection, 400/404/409, versioned export, staging restore, corrupt replay rejection, failed snapshot abort and 30-snapshot retention passed. Chrome and Docker checks below. |

### Sample search

The engine returned `Stockfish 19` and `nn-1a298aa575a0.nnue`. After the handshake, options, readiness checks and game reset the Windows one-shot test used

```text
position startpos moves f2f3 e7e5 g2g4
go mate 1
```

Result at ply 3 was `bestmove d8h4`, SAN `Qh4#`, depth 1, 31 nodes, raw mate +1 for Black, White-relative mate −1. The rules engine confirmed terminal 0–1 after the move. No search is needed for the terminal board. The actual container also completed the five-position quick analysis, recorded the review, restarted and returned the same move and review without any network interface beyond loopback.

### Tests and browser

- Clean `npm ci` in both packages. Node 22.23.3 and npm 10.9.9 on Windows. Native Windows universal engine selected x86-64-avx512icl, MinGW g++ 15.2.0. Docker used Node 22.24.0 on Alpine amd64, generic x86-64 SSE2, g++ 15.2.0. See [provenance](NOTICES.md).
- `npm test` in server with STOCKFISH_PATH set passed **14 of 14**. The final tar in Docker 20.10.3 also passed **14 of 14** with networking disabled. `npm run build` in web passed.
- `powershell -ExecutionPolicy Bypass -File ./tests/smoke.ps1` passed with a temporary loopback server and disposable data folder. Verified public health, 401 without Basic credentials, authenticated success, 400, 404, 409, PGN write, note patch, JSON export, guarded restore, snapshot presence and note readback.
- `npm run journey` in web ran Chrome at 1440 × 960 and 390 × 844. Entered an unfinished game and saw rejection, imported the fixture, started Stockfish, navigated by arrow key and button, saved a note, reloaded, attempted g2–g4 by tapping, added a synthetic friend and verified persistence. The run covered the archive, analysis, practice, answer, review inbox, players, trends, queue, settings, import and event standings. No page errors, browser requests to external hosts, horizontal page overflows or axe WCAG 2 A/AA and 2.1 A/AA violations in the 12 captured states. Screenshots are local in `.local/screens`, excluded from Git.
- Fixed two issues exposed by these checks. Long temporary paths needed a shorter SQLite snapshot suffix on Windows. Board coordinate labels needed appropriate accessible names and the statistics table needed a keyboard focus target.

### Ten-game performance

`node bench.js` in server generates deterministic legal games with seed 12345678, alternating the perspective. It measures the queue's quick pass plus up to three pairs of deeper searches. Search options were one thread, 64 MiB hash, MultiPV 1 and budgets 50,000 / 500,000 nodes. No user games were sampled. The random moves exercise different position counts but are not a model of human play.

| Plies | 24 | 32 | 40 | 44 | 52 | 60 | 64 | 70 | 71 | 96 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Windows seconds | 5.107 | 12.023 | 9.007 | 7.088 | 6.753 | 7.771 | 7.786 | 7.643 | 6.278 | 9.423 |
| Alpine seconds | 11.471 | 14.027 | 14.239 | 15.040 | 17.412 | 17.538 | 15.785 | 15.790 | 14.875 | 16.949 |

- The benchmark uses nearest-rank percentiles. Windows p50/p95 were **7.643 / 12.023 s**. Alpine p50/p95 were **15.040 / 17.538 s**. The midpoint medians of the two middle observations are 7.707 and 15.413 s respectively. Both runs had 562 nonterminal first-pass searches with p50/p95 depth **15 / 17**.
- Windows sampled Stockfish peak working set at **321.2 MiB** and CPU at **37.92 CPU-seconds** over an 80.34 s harness run. This measures the child only. The Docker Desktop benchmark recorded **268.0 MiB** peak for the container and **156.86 CPU-seconds**, including 139.7 nice CPU-seconds, about one core over the batch. The measurements use different scopes and include concurrent workstation activity. The 60-ply game had 61 positions and six verification searches.
- To repeat inside a locally built image, mount the benchmark script with `docker run --rm --network none -v "${PWD}/server/bench.js:/app/server/bench.js:ro" chess-analyzer:latest node bench.js`. For resource accounting, read `/sys/fs/cgroup/memory.peak` and `/sys/fs/cgroup/cpu.stat` in the same container before it exits. No NAS ETA is inferred.

### Packaging and release checks

The final ignored local artifact `chess-analyzer-image.tar` is 221,062,656 bytes. Its SHA-256 is `a0e054854beb266143531249de56b0194c26f27d415220bbfc3a5550013fc9ce`. This hash identifies this build only. A later build can have a different timestamp or base image.

- Ran `powershell -ExecutionPolicy Bypass -File ./build-image.ps1`. Inspected `make help`, source and NNUE hashes and compiler output. Runtime `ldd` resolved musl, libgcc and libstdc++.
- Ran `docker run --rm -v "${PWD}:/repo:ro" -w /repo docker/compose:1.28.5 config`. Passed. The current Compose warning about the 3.8 version field is expected.
- Local Docker Desktop 4.93.0, Engine 29.8.1. Used a new Compose project, throwaway DATA_PATH and `HOST_PORT=127.0.0.1:18095`. Ran `docker compose up -d --build --wait`, verified healthy, root, engine, PGN, analysis, review and the DB file, then `docker compose down` and `docker compose up -d --wait` on the same folder and checked the review again. Removed the test container, network and mount.
- Loaded the actual tar, launched the app with `--network none` and a temporary volume inside a disposable `docker:20.10.3-dind` daemon, also offline. Verified health, root, real write and analysis, restart persistence and all 14 tests. The test daemon and volume were removed. The probe in tests/container-probe.mjs accepts `initial` and `restart` and must only be run against disposable data.
- Checked GitHub release metadata for checkout 7.0.1, setup-buildx 4.4.1, metadata 6.2.0, build-push 7.4.0, login 4.8.0 and upload-artifact 7.0.2. `actionlint -color=false ../.github/workflows/docker-image.yml` passed with 1.7.12. The workflow was not dispatched and no image was published.

### Still to verify

1. Confirm the provisional 8095 host port, DSM wizard, physical storage permissions and resource impact on the DS923+ with another service active. Verify a real overnight window and 24-hour rotation on that hardware. Keep one thread until measured.
2. Live archive behaviour and delays, including the first sync for fabrikanten and friends, remain intentionally untested. Test on explicit opt-in only. No dashboard service was contacted.
3. Real phone touch, home-screen installation, VoiceOver/TalkBack, keyboard-only usability beyond the tested flows and an actual HTTPS reverse proxy need device checks. Automated axe checks are partial coverage.
4. This is the first schema. A synthetic v1 → v2 migration verified snapshot separation and data retention. No earlier release image exists for read/write rollback. Use a fresh snapshot folder for an actual rollback. GitHub-hosted CI, release publishing, pairing and tournament administration were outside the local checks.
