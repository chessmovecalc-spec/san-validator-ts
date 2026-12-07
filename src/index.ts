/**
 * san-validator-ts: parse and validate chess SAN (Standard Algebraic Notation)
 * move strings without a board. It checks the *syntax* of a move (and the
 * rules that can be checked from the string alone, such as pawn captures
 * landing on an adjacent file or promotions happening only on the last rank).
 * It does not know the position, so it cannot tell whether a move is legal.
 */

export type PieceName = "king" | "queen" | "rook" | "bishop" | "knight" | "pawn";
export type Annotation = "!!" | "!" | "!?" | "?!" | "?" | "??";

export interface ParsedMove {
  valid: true;
  san: string;
  piece: PieceName;
  castling: "kingside" | "queenside" | null;
  /** Disambiguation hints, e.g. "b" in Nbd7 or "1" in R1e2. */
  fromFile: string | null;
  fromRank: string | null;
  /** Destination square, e.g. "e4". null for castling. */
  to: string | null;
  capture: boolean;
  promotion: Exclude<PieceName, "king" | "pawn"> | null;
  check: boolean;
  checkmate: boolean;
  annotation: Annotation | null;
  explanation: string;
}

export interface InvalidMove {
  valid: false;
  san: string;
  error: string;
}

export type SanResult = ParsedMove | InvalidMove;

const PIECES: Record<string, PieceName> = {
  K: "king", Q: "queen", R: "rook", B: "bishop", N: "knight",
};

export const ANNOTATION_MEANINGS: Record<Annotation, string> = {
  "!!": "a brilliant move",
  "!": "a good move",
  "!?": "an interesting move",
  "?!": "a dubious move",
  "?": "a mistake",
  "??": "a blunder",
};

// Groups: 1 piece, 2 from-file, 3 from-rank, 4 capture, 5 to-square, 6 promotion
const PIECE_RE = /^([KQRBN])([a-h])?([1-8])?(x)?([a-h][1-8])$/;
const PAWN_RE = /^(?:([a-h])(x))?([a-h][1-8])(?:=([QRBN]))?$/;
const CASTLE_RE = /^(O-O-O|O-O)$/;

function fail(san: string, error: string): InvalidMove {
  return { valid: false, san, error };
}

/** Parse a single SAN move string. Never throws. */
export function parseSan(input: string): SanResult {
  const san = typeof input === "string" ? input.trim() : "";
  if (san === "") return fail(String(input), "Empty move string.");

  let body = san;

  // 1. Annotation suffix (longest first).
  let annotation: Annotation | null = null;
  for (const a of ["!!", "??", "!?", "?!", "!", "?"] as Annotation[]) {
    if (body.endsWith(a)) {
      annotation = a;
      body = body.slice(0, -a.length);
      break;
    }
  }
  if (/[!?]$/.test(body)) return fail(san, "Too many annotation symbols; use one of !!, !, !?, ?!, ?, ??.");

  // 2. Check / mate suffix.
  let check = false;
  let checkmate = false;
  if (body.endsWith("#")) {
    checkmate = true;
    body = body.slice(0, -1);
  } else if (body.endsWith("+")) {
    check = true;
    body = body.slice(0, -1);
  }
  if (/[+#]$/.test(body)) return fail(san, "Use a single + for check or # for mate, not both or doubled.");

  const base = {
    valid: true as const, san, fromFile: null, fromRank: null, capture: false,
    promotion: null, check, checkmate, annotation,
  };

  // 3. Castling.
  if (/^0-0(-0)?$/.test(body)) return fail(san, "Castling is written with the capital letter O (O-O / O-O-O), not the digit zero.");
  const c = CASTLE_RE.exec(body);
  if (c) {
    const move: Omit<ParsedMove, "explanation"> = {
      ...base, piece: "king", castling: c[1] === "O-O" ? "kingside" : "queenside", to: null,
    };
    return { ...move, explanation: explain(move) };
  }

  // 4. Piece moves.
  const p = PIECE_RE.exec(body);
  if (p) {
    const [, letter, fromFile, fromRank, x, to] = p;
    if (letter === "K" && (fromFile || fromRank)) return fail(san, "A king move never needs disambiguation (there is only one king per side).");
    if (fromFile && fromRank && fromFile + fromRank === to) return fail(san, "The origin square cannot equal the destination square.");
    const move: Omit<ParsedMove, "explanation"> = {
      ...base, piece: PIECES[letter], castling: null,
      fromFile: fromFile ?? null, fromRank: fromRank ?? null, capture: x === "x", to,
    };
    return { ...move, explanation: explain(move) };
  }

  // 5. Pawn moves.
  const q = PAWN_RE.exec(body);
  if (q) {
    const [, fromFile, x, to, promo] = q;
    const toFile = to[0];
    const toRank = to[1];
    if (fromFile && Math.abs(fromFile.charCodeAt(0) - toFile.charCodeAt(0)) !== 1) {
      return fail(san, `A pawn captures diagonally, so it can only go from the ${fromFile}-file to an adjacent file, not the ${toFile}-file.`);
    }
    const lastRank = toRank === "1" || toRank === "8";
    if (lastRank && !promo) return fail(san, `A pawn reaching ${to} must promote; add =Q, =R, =B or =N.`);
    if (!lastRank && promo) return fail(san, `Promotion is only possible on the 1st or 8th rank, not on ${to}.`);
    const move: Omit<ParsedMove, "explanation"> = {
      ...base, piece: "pawn", castling: null, fromFile: fromFile ?? null,
      capture: x === "x", to, promotion: promo ? (PIECES[promo] as ParsedMove["promotion"]) : null,
    };
    return { ...move, explanation: explain(move) };
  }

  // 6. Helpful errors for common mistakes.
  if (/^[kqrbnp]/.test(body) && /^[kqrbn][a-h]?[1-8]?x?[a-h][1-8]$/i.test(body)) {
    return fail(san, "Piece letters must be uppercase (K, Q, R, B, N); lowercase letters are files.");
  }
  if (/^P/.test(body)) return fail(san, "Pawn moves have no piece letter in SAN: write e4, not Pe4.");
  if (/^[a-h][1-8]-?[a-h][1-8]/.test(body)) return fail(san, "This looks like long algebraic / UCI notation (e2e4); SAN names only the destination, e.g. e4.");
  if (/[a-h][1-8]\(?[QRBN]\)?$/.test(body) || /=[a-z]$/.test(body)) {
    return fail(san, "Promotion is written with = and an uppercase piece letter, e.g. e8=Q.");
  }
  if (/[i-z9]|[a-h]0/.test(body)) return fail(san, "Squares run from a1 to h8; this move names a square off the board.");
  return fail(san, "Not a valid SAN move.");
}

/** Convenience: true if the string is syntactically valid SAN. */
export function isValidSan(input: string): boolean {
  return parseSan(input).valid;
}

function article(piece: string): string {
  return /^[aeiou]/.test(piece) ? "an" : "a";
}

/** Build a plain-English sentence for a parsed move. */
export function explain(m: Omit<ParsedMove, "explanation">): string {
  let s: string;
  if (m.castling) {
    s = m.castling === "kingside"
      ? "Castles kingside (short castling): the king moves two squares toward the h-rook and the rook jumps over it"
      : "Castles queenside (long castling): the king moves two squares toward the a-rook and the rook jumps over it";
  } else {
    const piece = m.piece === "pawn" ? "Pawn" : m.piece[0].toUpperCase() + m.piece.slice(1);
    let from = "";
    if (m.piece === "pawn" && m.fromFile) from = ` on the ${m.fromFile}-file`;
    else if (m.fromFile && m.fromRank) from = ` on ${m.fromFile}${m.fromRank}`;
    else if (m.fromFile) from = ` on the ${m.fromFile}-file`;
    else if (m.fromRank) from = ` on rank ${m.fromRank}`;
    s = m.capture ? `${piece}${from} captures on ${m.to}` : `${piece}${from} moves to ${m.to}`;
    if (m.promotion) s += ` and promotes to ${article(m.promotion)} ${m.promotion}`;
  }
  if (m.checkmate) s += ", delivering checkmate";
  else if (m.check) s += ", giving check";
  s += ".";
  if (m.annotation) s += ` Annotated ${m.annotation}: ${ANNOTATION_MEANINGS[m.annotation]}.`;
  return s;
}
