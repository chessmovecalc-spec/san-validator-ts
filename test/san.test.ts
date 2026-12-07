import { test } from "node:test";
import * as assert from "node:assert/strict";
import { parseSan, isValidSan } from "../src/index";

function ok(san: string) {
  const r = parseSan(san);
  if (!r.valid) throw new Error(`${san} should be valid: ${r.error}`);
  return r;
}
function bad(san: string, re: RegExp) {
  const r = parseSan(san);
  assert.equal(r.valid, false, `${san} should be invalid`);
  if (!r.valid) assert.match(r.error, re);
}

test("simple pawn push", () => {
  const r = ok("e4");
  assert.equal(r.piece, "pawn"); assert.equal(r.to, "e4"); assert.equal(r.capture, false);
  assert.equal(r.explanation, "Pawn moves to e4.");
});
test("piece move", () => { const r = ok("Nf3"); assert.equal(r.piece, "knight"); assert.equal(r.to, "f3"); });
test("pawn capture", () => {
  const r = ok("exd5"); assert.equal(r.fromFile, "e"); assert.equal(r.capture, true);
  assert.equal(r.explanation, "Pawn on the e-file captures on d5.");
});
test("piece capture with check", () => {
  const r = ok("Bxf7+"); assert.equal(r.capture, true); assert.equal(r.check, true);
  assert.equal(r.explanation, "Bishop captures on f7, giving check.");
});
test("file disambiguation", () => { const r = ok("Nbd7"); assert.equal(r.fromFile, "b"); assert.equal(r.fromRank, null); });
test("rank disambiguation", () => { const r = ok("R1e2"); assert.equal(r.fromRank, "1"); assert.equal(r.explanation, "Rook on rank 1 moves to e2."); });
test("full-square disambiguation with capture", () => {
  const r = ok("Qh4xe1"); assert.equal(r.fromFile, "h"); assert.equal(r.fromRank, "4"); assert.equal(r.capture, true);
});
test("kingside castling", () => { const r = ok("O-O"); assert.equal(r.castling, "kingside"); assert.equal(r.piece, "king"); assert.equal(r.to, null); });
test("queenside castling with mate", () => {
  const r = ok("O-O-O#"); assert.equal(r.castling, "queenside"); assert.equal(r.checkmate, true);
  assert.match(r.explanation, /delivering checkmate\.$/);
});
test("promotion", () => { const r = ok("e8=Q"); assert.equal(r.promotion, "queen"); assert.equal(r.explanation, "Pawn moves to e8 and promotes to a queen."); });
test("capture-promotion to knight with check", () => {
  const r = ok("exd8=N+"); assert.equal(r.promotion, "knight"); assert.equal(r.capture, true); assert.equal(r.check, true);
});
test("black promotion on rank 1", () => { assert.equal(ok("a1=R").promotion, "rook"); });
test("annotations", () => {
  assert.equal(ok("Qxh7+!!").annotation, "!!");
  assert.equal(ok("g4?!").annotation, "?!");
  assert.equal(ok("Nf6!?").annotation, "!?");
  const r = ok("Kh1??"); assert.equal(r.annotation, "??"); assert.match(r.explanation, /a blunder\.$/);
});
test("checkmate on a piece move", () => { const r = ok("Qxf7#"); assert.equal(r.checkmate, true); assert.equal(r.check, false); });
test("whitespace is trimmed", () => assert.equal(ok("  Nc3 ").to, "c3"));

// ---- invalid cases ----
test("empty string", () => bad("", /Empty/));
test("zeros in castling", () => bad("0-0", /capital letter O/));
test("lowercase piece letter", () => bad("nf3", /uppercase/));
test("pawn letter", () => bad("Pe4", /no piece letter/));
test("UCI notation", () => bad("e2e4", /UCI/));
test("off-board square", () => bad("Ni9", /off the board/));
test("missing promotion", () => bad("e8", /must promote/));
test("promotion on wrong rank", () => bad("e6=Q", /only possible on the 1st or 8th/));
test("promotion to king", () => bad("e8=K", /Promotion is written|Not a valid/));
test("pawn capture to non-adjacent file", () => bad("exg5", /adjacent file/));
test("king disambiguation", () => bad("Kfe2", /never needs disambiguation/));
test("origin equals destination", () => bad("Ne4e4", /cannot equal/));
test("double check suffix", () => bad("Qh5++", /single \+/));
test("too many annotations", () => bad("e4!!!", /Too many/));
test("promotion without =", () => bad("e8Q", /written with =/));
test("garbage", () => bad("hello", /Not a valid|off the board/));
test("isValidSan helper", () => { assert.equal(isValidSan("Nf3"), true); assert.equal(isValidSan("Nf9"), false); });
