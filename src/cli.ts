#!/usr/bin/env node
import { parseSan } from "./index";

const moves = process.argv.slice(2);
if (moves.length === 0) {
  console.error("Usage: san-explain <move> [move ...]   e.g. san-explain Nbd7 exd8=Q+ O-O-O#");
  process.exit(2);
}
let bad = 0;
for (const mv of moves) {
  const r = parseSan(mv);
  if (r.valid) console.log(`${mv.padEnd(10)} OK       ${r.explanation}`);
  else { bad++; console.log(`${mv.padEnd(10)} INVALID  ${r.error}`); }
}
process.exit(bad ? 1 : 0);
