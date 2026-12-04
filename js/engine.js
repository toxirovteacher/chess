// Stockfish in a Web Worker. One engine for the whole site, loaded only when a page needs it.
const ENGINE_URL = new URL("../vendor/stockfish/stockfish-19-lite-single.js", import.meta.url).href;
const SKILL = [0, 2, 4, 6, 8, 10, 12, 15, 18, 20];
const MOVETIME = [80, 120, 160, 220, 300, 400, 550, 750, 1000, 1400];

let instance = null;

export function getEngine() {
  if (instance) return instance;
  const worker = new Worker(ENGINE_URL);
  let lineHandler = null;
  worker.onmessage = (e) => lineHandler && lineHandler(String(e.data));
  const send = (cmd) => worker.postMessage(cmd);

  let queue = Promise.resolve();
  // Run one search; resolve with {best, score} where score is from the side to move.
  const search = (fen, goCmd, setup = []) =>
    (queue = queue.then(() => new Promise((resolve) => {
      let score = { cp: 0 };
      lineHandler = (line) => {
        if (line.startsWith("info") && line.includes(" score ")) {
          const m = line.match(/score (cp|mate) (-?\d+)/);
          if (m) score = m[1] === "cp" ? { cp: +m[2] } : { mate: +m[2] };
        } else if (line.startsWith("bestmove")) {
          lineHandler = null;
          const best = line.split(" ")[1];
          resolve({ best: best && best !== "(none)" ? best : null, score });
        }
      };
      setup.forEach(send);
      send(`position fen ${fen}`);
      send(goCmd);
    })));

  const ready = new Promise((resolve) => {
    lineHandler = (line) => { if (line === "readyok") { lineHandler = null; resolve(); } };
    send("uci");
    send("isready");
  });
  queue = ready;

  instance = {
    ready,
    /** Computer move at strength 1..10. */
    bestMove: (fen, level = 3) => {
      const i = Math.max(1, Math.min(10, level)) - 1;
      return search(fen, `go movetime ${MOVETIME[i]}`, [`setoption name Skill Level value ${SKILL[i]}`]).then((r) => r.best);
    },
    /** Full-strength evaluation for hints and review. */
    evaluate: (fen, depth = 12) => search(fen, `go depth ${depth}`, ["setoption name Skill Level value 20"]),
  };
  return instance;
}
