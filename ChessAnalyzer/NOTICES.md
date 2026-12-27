# Engine and third-party material

## Opening catalogue

The [lichess-org/chess-openings tables at 48a8c0e](https://github.com/lichess-org/chess-openings/tree/48a8c0e733facfdc9a3723fe882e51ec28014074) are distributed under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The build tool replays the five TSV files to produce local ECO codes, names, move lists and position keys. The trainer uses these static files offline. The short Swedish and English lessons are part of Efterdrag.

## Stockfish

The official [Stockfish 19 release](https://github.com/official-stockfish/Stockfish/releases/tag/sf_19) is built unmodified from [edb0d9db6731067ec50ce619ff372b463bc4dd5d](https://github.com/official-stockfish/Stockfish/tree/edb0d9db6731067ec50ce619ff372b463bc4dd5d). The engine is a separate native process speaking [UCI](https://official-stockfish.github.io/docs/stockfish-wiki/UCI-Protocol-and-Stockfish-Commands.html). See [upstream distribution terms](https://github.com/official-stockfish/Stockfish#terms-of-use) and [build instructions](https://official-stockfish.github.io/docs/stockfish-wiki/Compiling-from-source.html).

The image ships the exact compressed source, inline network's original file, build script, AUTHORS, upstream README, GPLv3 Copying.txt and compiler output under `/usr/share/doc/stockfish`. Retain them with redistributed builds. To extract them from a loaded image without starting the app, use

```powershell
$sourceContainer = docker create chess-analyzer:latest
docker cp "${sourceContainer}:/usr/share/doc/stockfish" ./stockfish-source
docker rm -v $sourceContainer
```

| File | SHA-256 |
| --- | --- |
| [Source tarball](https://codeload.github.com/official-stockfish/Stockfish/tar.gz/edb0d9db6731067ec50ce619ff372b463bc4dd5d) | `4fc20699a5ecf7883b036ce180020f5e57979623ad719fd2a52839209521581b` |
| [Official network nn-1a298aa575a0.nnue](https://github.com/official-stockfish/networks/blob/master/nn-1a298aa575a0.nnue) | `1a298aa575a085434d29027978dc36867fe9c5bcea9376654b7a8eba1e52dfc2` |
| [Windows universal test package](https://github.com/official-stockfish/Stockfish/releases/download/sf_19/stockfish-windows-x86-64-universal.zip) | `3c8bf1f9ea66a09350a40df4f632288285ac206d99f33ab5842c408fc30b48a7` |

The network is 98,511,183 bytes. Its full Git LFS digest matched the downloaded file. `build-stockfish.sh` checks the entire source and network digests before compiling. The network URL resolves by content-derived name, and a mismatch aborts the build. `make help` confirmed generic x86-64 SSE2, followed by `make net ARCH=x86-64` and `make -j2 build ARCH=x86-64`. The image requires no runtime download. Search identity includes a SHA-256 digest of the installed executable as well as its UCI name and network option.

## Interface and dependencies

The app mark, layout and charts are original. See [bundled web licenses](web/public/licenses.txt) and each package lock for versions, license metadata and integrity values.

| Dependency | Use | License |
| --- | --- | --- |
| [Wikimedia standard chess pieces](https://commons.wikimedia.org/wiki/Category:SVG_chess_pieces/Standard) | Cburnett and Rfc1394, arranged by shaack, unmodified `standard.svg` sprite from cm-chessboard 8.15.8 | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) |
| cm-chessboard 8.15.8 | Package providing the sprite. Its JavaScript and Staunty artwork are unused | MIT for code, artwork as above |
| Manrope via @fontsource-variable/manrope 5.3.2 | Local WOFF2 | OFL 1.1 |
| @lucide/vue 1.96.0 | Navigation icons | ISC and included notices |
| chess.js 1.4.0 | Rules, SAN, legal replay, practice | BSD-2-Clause |
| Vue 3.5.48 and Express 4.22.3 | Client and HTTP server | MIT |
| Vite 6.4.6, @vitejs/plugin-vue 5.2.4, Prettier 3.10.3 | Build and development | MIT |
| Playwright Core 1.66.1, axe-core 4.14.1, resvg-js 2.6.2 | Test and icon generation | Apache 2.0, MPL 2.0, MPL 2.0 respectively |

The only application network integration is the opt-in [Published-Data API](https://www.chess.com/news/view/published-data-api). See the [standalone-app guidance](https://support.chess.com/en/articles/9650547-what-is-the-pubapi-and-how-do-i-use-it) and [PGN export guide](https://support.chess.com/en/articles/8705305-how-do-i-get-a-pgn-of-my-game). No proprietary board, pieces, scoring or coaching content is used.

Efterdrag är ett fristående projekt utan koppling till Chess.com.
