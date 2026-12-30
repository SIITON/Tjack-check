# Efterdrag project guide

Read ../docs/CHESS-ANALYZER.md, ../docs/SYNOLOGY.md, ../docs/NEW-CONTAINER.md, README.md and VERIFICATION.md. Keep this app in ChessAnalyzer. The GitHub workflow belongs under the repository root so Actions finds it. Do not edit sibling apps, access real archives or use personal files in tests. Use disposable storage. The owner handles commits, publishing and NAS operations.

## Port registry

| Container | Host TCP | Internal TCP | Volume |
| --- | --- | --- | --- |
| chess-analyzer | 8095 provisional | 8080 | /volume1/docker/chess-analyzer/data |

The parent registry was unavailable. HusHem documents existing assignments 8090 through 8094 and 8096. Verify 8095 on the physical NAS before launch. Use HOST_PORT to change the host side.

## Structure

- server/src/index.js runs one Express 4 server and one Worker. Server and web have independent lockfiles. Node 22.13+ in the 22 line. Use npm ci in each directory.
- server/src/imports handles bounded PGN tokenization, chess.js replay, identity and fixed-origin archive GETs. Untrusted information stays out of engine commands. The archive accepts only finished standard games. No live feed, FEN search endpoint or overlay.
- server/src/coach.js and coach-state.js own offline sparring positions and turns. Keep training separate from archive metrics, preserve the full opening prefix and reset limited engine strength after each reply. server/src/training.js pins daily positions to saved runs. progress.js combines dated rewards across the shared learner profile. Check retries, hints, Stockholm midnight and restore when changing scoring.
- A coach draft is separate from played moves. Only request a strength-limited reply after acceptance. Validate all stored lines on restore and keep assisted turns out of mastery. Keep shared/endgames.js IDs stable because games and lesson rewards reference them.
- server/src/engine implements native UCI and exact root lines. Preserve both side-relative raw scores and White-relative display values. Replay the complete prefix. Use the same root for deep checks and alternative attempts. Never count bounded scores, mate or unknowns as centipawns.
- server/src/queue uses one lease and search boundary per step. Interactive attempts preempt ordinary analyses. Never enqueue searches as a side effect of sync. Keep the active job key unique and old runs versioned.
- server/src/db uses SQLite WAL, foreign keys, ordered migrations, staging restore and independent snapshots. Append migrations only. Test pre-migration snapshots and preserve prior schemas. Update portable export version and validation when the schema changes.
- shared/calc.js holds pure analysis, statistics and Stockholm calendar calculations. Review inbox and dashboard use finished current revisions only. Keep the dashboard secret separate from owner access.
- web/src contains Swedish Vue 3 components, hash routes, SVG graphs, local artwork, keyboard controls, tap practice and debounced writes. Do not embed remote assets or leak an answer into a practice prompt.
- Tournament tables derive from PGN Event and Round. Later pairing support can attach a tournament identifier and ordered participant list to the existing shared game IDs. Avoid counting a shared game once per tracked player.

## Verification

Run the README steps with STOCKFISH_PATH set. Keep the network fixtures synthetic and Chrome on its isolated test profile. Check desktop, 390 px, engine-unavailable mode, backup failure, a clean restore and the tar in a disposable 20.10.3 daemon. Keep source, network and Windows test digests in sync when changing Stockfish. Target linux/amd64, generic x86-64 SSE2, Alpine, DSM 7.1 Docker package and Compose 1.28.5. Never infer DS923+ speed from PC benchmarks.
