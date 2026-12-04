# EduNest Chess

A bilingual (English / Uzbek) chess school by Teacher A'zamjon Toxirov: lessons on a live board, rated puzzles, games against the computer and game review.

- Plain HTML, CSS and JavaScript, no build step. Open `index.html` through any static server.
- Tests: `node --test tests/*.test.mjs`
- Hosting: Vercel (static). Headers in `vercel.json`.
- Plan: `docs/superpowers/plans/`.

## Credits

chess.js (BSD-2-Clause), cm-chessboard (MIT), Stockfish (GPL v3, unmodified build, source: https://github.com/official-stockfish/Stockfish), Lichess puzzle database (CC0), Onest font (SIL OFL). Licence files are kept next to each library in `vendor/` and `fonts/`.
