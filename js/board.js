// Interactive board on top of cm-chessboard, with chess.js deciding what is legal.
import { Chessboard, COLOR, INPUT_EVENT_TYPE } from "../vendor/cm-chessboard/src/Chessboard.js";
import { Markers, MARKER_TYPE } from "../vendor/cm-chessboard/src/extensions/markers/Markers.js";
import { Arrows, ARROW_TYPE } from "../vendor/cm-chessboard/src/extensions/arrows/Arrows.js";
import { PromotionDialog, PROMOTION_DIALOG_RESULT_TYPE } from "../vendor/cm-chessboard/src/extensions/promotion-dialog/PromotionDialog.js";
import { Chess } from "../vendor/chessjs/chess.js";
import { load } from "./store.js";

export { ARROW_TYPE, MARKER_TYPE, Chess, INPUT_EVENT_TYPE };

/** A plain board with no chess rules, for mini-games that use their own rules. */
export function rawBoard(el, position) {
  return new Chessboard(el, {
    position,
    assetsUrl: ASSETS,
    style: { cssClass: "default", showCoordinates: true, pieces: { file: `pieces/${load().settings.pieces}.svg` }, animationDuration: 160 },
    extensions: [{ class: Markers, props: { autoMarkers: MARKER_TYPE.frame } }],
  });
}
const ASSETS = new URL("../vendor/cm-chessboard/assets/", import.meta.url).href;

/**
 * createBoard(el, opts)
 *  opts.fen          starting position
 *  opts.orientation  "w" | "b"
 *  opts.canMove(game) -> bool   whether the user may move now (default: always)
 *  opts.onMove(move, game) -> bool | Promise<bool>  called after a legal user move is applied to `game`;
 *                     return false to take it back (e.g. a wrong lesson answer)
 */
export function createBoard(el, opts = {}) {
  const game = new Chess(opts.fen);
  const cb = new Chessboard(el, {
    position: game.fen(),
    orientation: opts.orientation === "b" ? COLOR.black : COLOR.white,
    assetsUrl: ASSETS,
    style: { cssClass: "default", showCoordinates: true, pieces: { file: `pieces/${load().settings.pieces}.svg` }, animationDuration: 180 },
    extensions: [{ class: Markers, props: { autoMarkers: MARKER_TYPE.frame } }, { class: Arrows }, { class: PromotionDialog }],
  });

  const markLast = (m) => {
    cb.removeMarkers(MARKER_TYPE.square);
    if (m) { cb.addMarker(MARKER_TYPE.square, m.from); cb.addMarker(MARKER_TYPE.square, m.to); }
  };

  async function finishMove(from, to, promotion) {
    const before = game.fen();
    let move;
    try { move = game.move({ from, to, promotion }); } catch { move = null; }
    if (!move) return false;
    await cb.setPosition(game.fen(), true);
    markLast(move);
    const ok = await (opts.onMove ? opts.onMove(move, game) : true);
    if (ok === false) {
      game.load(before);
      await cb.setPosition(before, true);
      markLast(null);
    }
    return true;
  }

  function handler(e) {
    switch (e.type) {
      case INPUT_EVENT_TYPE.moveInputStarted: {
        if (opts.canMove && !opts.canMove(game)) return false;
        const moves = game.moves({ square: e.squareFrom, verbose: true });
        cb.addLegalMovesMarkers?.(moves);
        return moves.length > 0;
      }
      case INPUT_EVENT_TYPE.validateMoveInput: {
        const moves = game.moves({ square: e.squareFrom, verbose: true }).filter((m) => m.to === e.squareTo);
        if (!moves.length) return false;
        if (moves.some((m) => m.promotion)) {
          cb.showPromotionDialog(e.squareTo, game.turn() === "w" ? COLOR.white : COLOR.black, (r) => {
            if (r.type === PROMOTION_DIALOG_RESULT_TYPE.pieceSelected) finishMove(e.squareFrom, e.squareTo, r.piece.charAt(1));
            else cb.setPosition(game.fen(), true);
          });
          return true;
        }
        setTimeout(() => finishMove(e.squareFrom, e.squareTo), 0);
        return true;
      }
      case INPUT_EVENT_TYPE.moveInputCanceled:
      case INPUT_EVENT_TYPE.moveInputFinished:
        cb.removeLegalMovesMarkers?.();
        return true;
      default:
        return true;
    }
  }
  cb.enableMoveInput(handler);

  return {
    game,
    cb,
    /** Show a position (and optionally the move that led to it). */
    async set(fen, lastMove = null, animated = true) {
      if (game.fen() !== fen) game.load(fen);
      await cb.setPosition(fen, animated);
      markLast(lastMove);
    },
    /** Redraw after the game was changed directly (e.g. undo), keeping its history. */
    async sync(lastMove = null) {
      await cb.setPosition(game.fen(), true);
      markLast(lastMove);
    },
    /** Play a move for the computer / puzzle opponent: uci like "e2e4" or "e7e8q". */
    async play(uci) {
      const move = game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
      await cb.setPosition(game.fen(), true);
      markLast(move);
      return move;
    },
    arrow(from, to, type = ARROW_TYPE.success) { cb.addArrow(type, from, to); },
    highlight(squares) { squares.forEach((s) => cb.addMarker(MARKER_TYPE.circlePrimary, s)); },
    clear() { cb.removeArrows(); cb.removeMarkers(MARKER_TYPE.circlePrimary); cb.removeMarkers(MARKER_TYPE.circleDanger); },
    async flip() { await cb.setOrientation(cb.getOrientation() === COLOR.white ? COLOR.black : COLOR.white, true); },
    async orient(color) { await cb.setOrientation(color === "b" ? COLOR.black : COLOR.white, false); },
    destroy() { cb.destroy(); },
  };
}
