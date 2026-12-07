# san-validator-ts

A small, zero-dependency TypeScript library and CLI that parses and validates chess moves written in **SAN (Standard Algebraic Notation)**, the notation used in PGN files and scoresheets. For every move it returns a structured object and a plain-English explanation, and for bad input it returns a specific error message instead of a generic "invalid".

It understands:

- piece moves (`Nf3`) and pawn moves (`e4`)
- captures (`Bxf7`, `exd5`)
- disambiguation by file, rank or full square (`Nbd7`, `R1e2`, `Qh4xe1`)
- promotion (`e8=Q`, `exd8=N`)
- castling (`O-O`, `O-O-O`)
- check and mate suffixes (`+`, `#`)
- move annotations (`!!`, `!`, `!?`, `?!`, `?`, `??`)

It does **not** need a board, so it checks syntax plus the rules that follow from the string alone (a pawn captures onto an adjacent file, promotion happens only on the 1st/8th rank and is mandatory there, a king never needs disambiguation). Whether a move is legal in a given position requires a move generator.

## Install

```bash
git clone https://github.com/chessmovecalc-spec/san-validator-ts.git
cd san-validator-ts
npm install
npm run build
```

Requires Node 18+. TypeScript is a dev dependency only; the compiled library has no runtime dependencies.

## Usage

### CLI

```console
$ node dist/src/cli.js e4 Nbd7 exd8=Q+ O-O-O# Qxh7+!! 0-0 exg5
e4         OK       Pawn moves to e4.
Nbd7       OK       Knight on the b-file moves to d7.
exd8=Q+    OK       Pawn on the e-file captures on d8 and promotes to a queen, giving check.
O-O-O#     OK       Castles queenside (long castling): the king moves two squares toward the a-rook and the rook jumps over it, delivering checkmate.
Qxh7+!!    OK       Queen captures on h7, giving check. Annotated !!: a brilliant move.
0-0        INVALID  Castling is written with the capital letter O (O-O / O-O-O), not the digit zero.
exg5       INVALID  A pawn captures diagonally, so it can only go from the e-file to an adjacent file, not the g-file.
```

The exit code is `1` if any move is invalid, so it can be used in scripts.

### Library

```ts
import { parseSan, isValidSan } from "san-validator-ts";

parseSan("Nbxd7+?!");
```

Output:

```json
{
  "valid": true,
  "san": "Nbxd7+?!",
  "fromFile": "b",
  "fromRank": null,
  "capture": true,
  "promotion": null,
  "check": true,
  "checkmate": false,
  "annotation": "?!",
  "piece": "knight",
  "castling": null,
  "to": "d7",
  "explanation": "Knight on the b-file captures on d7, giving check. Annotated ?!: a dubious move."
}
```

Invalid input never throws:

```ts
parseSan("Pe4");
// { valid: false, san: "Pe4", error: "Pawn moves have no piece letter in SAN: write e4, not Pe4." }

isValidSan("Nf9"); // false
```

## How it works

Parsing strips suffixes from the right, then matches the remaining body:

1. **Annotation**: the longest match of `!!`, `??`, `!?`, `?!`, `!`, `?` is removed.
2. **Check/mate**: a single trailing `#` or `+` is removed.
3. **Body**: matched against three patterns:
   - castling `O-O` / `O-O-O`
   - piece move `[KQRBN][a-h]?[1-8]?x?[a-h][1-8]`
   - pawn move `([a-h]x)?[a-h][1-8](=[QRBN])?`
4. **Semantic checks** that need no board: adjacent-file pawn captures, promotion only (and always) on rank 1/8, no disambiguation on king moves, origin square different from destination.
5. **Error hints**: if nothing matches, common mistakes are recognised (digit zeros in castling, lowercase piece letters, a `P` for pawns, UCI strings like `e2e4`, off-board squares, `e8Q` without `=`).

If you want a reference for what each symbol means, including the annotation glyphs, I built ChessMoveCalc and wrote up the full list at https://chessmovecalc.com/blog/chess-notation-symbols-explained/ .

## Tests

```bash
npm test
```

32 tests using the built-in `node:test` runner cover valid moves of every kind and 16 invalid inputs.

## License

MIT
