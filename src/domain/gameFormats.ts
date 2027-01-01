import {
  Color,
  GameState,
  Move,
  PieceKind,
  applyMove,
  exportGameJson,
  generateLegalMoves,
  getGameStart,
  importGameJson,
  initialState,
  moveToUsi,
  parseSfenPosition,
  parseUsiMove,
  toSfen,
  usiToSquare
} from "./shogi";

export type ExportFormat = "json" | "sfen" | "kif" | "csa";

const PIECE_TO_CSA: Record<PieceKind, string> = {
  P: "FU",
  L: "KY",
  N: "KE",
  S: "GI",
  G: "KI",
  B: "KA",
  R: "HI",
  K: "OU"
};

const CSA_TO_PIECE: Record<string, PieceKind> = {
  FU: "P",
  KY: "L",
  KE: "N",
  GI: "S",
  KI: "G",
  KA: "B",
  HI: "R",
  OU: "K",
  TO: "P",
  NY: "L",
  NK: "N",
  NG: "S",
  UM: "B",
  RY: "R"
};

const PROMOTED_CSA = new Set(["TO", "NY", "NK", "NG", "UM", "RY"]);
const FILE_NUMBERS = "１２３４５６７８９";
const RANK_NUMBERS = "一二三四五六七八九";
const KIF_PIECES: Record<string, PieceKind> = {
  成歩: "P",
  成香: "L",
  成桂: "N",
  成銀: "S",
  成角: "B",
  成飛: "R",
  歩: "P",
  香: "L",
  桂: "N",
  銀: "S",
  金: "G",
  角: "B",
  飛: "R",
  玉: "K",
  王: "K",
  と: "P",
  杏: "L",
  圭: "N",
  全: "S",
  馬: "B",
  龍: "R",
  竜: "R"
};

export function importGameFileContent(text: string, fileName = ""): GameState {
  const trimmed = text.trim();
  const lowerName = fileName.toLowerCase();

  if (lowerName.endsWith(".json") || trimmed.startsWith("{")) {
    const file=JSON.parse(trimmed);
    if (typeof file?.startedFrom==="string" && file.startedFrom!=="startpos") checkedStart(file.startedFrom);
    const state=importGameJson(file);
    if(typeof file.sfen==="string" && toSfen(state)!==toSfen(checkedStart(file.sfen)))
      throw new Error("保存された最終局面と指し手が一致しません。");
    if (file.moves.some((m:{color?:unknown},i:number)=>m?.color!==undefined && m.color!==state.history[i].color))
      throw new Error("棋譜の手番が一致しません。");
    return state;
  }
  if (
    lowerName.endsWith(".csa") ||
    trimmed.split(/\r?\n/).some((line) => /^[+-]\d{4}[A-Z]{2}/.test(line.trim()))
  ) {
    return importCsa(trimmed);
  }
  if (
    lowerName.endsWith(".sfen") ||
    trimmed.startsWith("sfen ") ||
    trimmed.startsWith("position ") ||
    /^[PLNSGBRKplnsgbrk1-9+\/]+\s+[bw]\s+/.test(trimmed)
  ) {
    return importSfen(trimmed);
  }
  return importKif(trimmed);
}

export function exportGameText(state: GameState, format: ExportFormat): string {
  if (format === "json") return JSON.stringify(exportGameJson(state), null, 2);
  if (format === "sfen") {
    const moves = state.history.map((record) => record.usi).join(" ");
    return moves.length > 0
      ? `position ${state.initialSfen ? `sfen ${state.initialSfen}` : "startpos"} moves ${moves}\n`
      : `sfen ${toSfen(state)}\n`;
  }
  if (format === "csa") return exportCsa(state);
  return exportKif(state);
}

export function downloadGameFile(state: GameState, format: ExportFormat) {
  const extension = format === "json" ? "json" : format;
  const blob = new Blob([exportGameText(state, format)], {
    type: format === "json" ? "application/json" : "text/plain"
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `shogi-game-${new Date()
    .toISOString()
    .slice(0, 19)
    .replaceAll(":", "-")}.${extension}`;
  link.click();
  URL.revokeObjectURL(url);
}

// Keep composed positions (including incomplete sets of pieces) usable.
// Do not accept malformed board symbols, unlimited hand counts or invalid turns.
function checkedStart(text:string) {
  const parts=text.trim().split(/\s+/);
  if(parts.length<2 || parts.length>4 || !/^[bw]$/.test(parts[1]) ||
    !parts[0].split("/").every(row=>/^(?:[1-9PLNSGBRK]|\+[PLNSBR])+$/i.test(row)) ||
    (parts[2]!==undefined && !/^(?:-|(?:(?:[2-9]|1[0-8])?[PLNSGBR])+)$/i.test(parts[2])) ||
    (parts[3]!==undefined && !/^[1-9]\d{0,8}$/.test(parts[3])))throw new Error("SFENの駒、手番、持ち駒または手数が不正です。");
  return parseSfenPosition(text);
}

export function importSfen(text: string): GameState {
  const normalized = text.trim().split(/\r?\n/, 1)[0];
  if (normalized.startsWith("position startpos")) {
    const moves = normalized.split(/\s+moves\s+/)[1]?.trim().split(/\s+/) ?? [];
    return applyUsiMoves(initialState(), moves);
  }

  const positionSfen = normalized.match(
    /^position\s+sfen\s+(.+?)(?:\s+moves\s+(.+))?$/
  );
  if (positionSfen) {
    const base = checkedStart(positionSfen[1]);
    const moves = positionSfen[2]?.trim().split(/\s+/) ?? [];
    return applyUsiMoves(base, moves);
  }

  const raw = normalized.replace(/^sfen\s+/, "");
  return checkedStart(raw.split(/\r?\n/)[0]);
}

export function importCsa(text: string): GameState {
  let state = initialState();
  const legacy = text.includes("N+Syogi Story Trainer") && text.includes("N-Syogi Story Trainer");
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (trimmed.startsWith("'SFEN ") && !state.history.length) {
      state = checkedStart(trimmed.slice(6));
      continue;
    }
    if (trimmed.startsWith("'")) {
      attachPendingComment(state,[trimmed.slice(1).trim()]);
      continue;
    }
    if (trimmed.startsWith("%")) {
      if (!state.result && trimmed==="%TORYO") state.result=resignResult(state.turn);
      if (!state.result && trimmed==="%SENNICHITE") state.result="千日手（指し直し）";
      break;
    }
    if (!/^[+-]\d{4}[A-Z]{2}/.test(trimmed)) continue;
    const color: Color = trimmed[0] === "+" ? "black" : "white";
    const from = trimmed.slice(1, 3);
    const to = trimmed.slice(3, 5);
    const code = trimmed.slice(5, 7);
    const kind = CSA_TO_PIECE[code];
    if (!kind || color!==state.turn || state.result) throw new Error("CSAの駒種または手番が一致しません。");
    const source = from==="00"?null:csaSquare(from);
    const piece = source ? state.board[source.y]?.[source.x] : null;
    const promoted=PROMOTED_CSA.has(code);
    if (source ? (!piece || piece.kind!==kind || (piece.promoted && !promoted && !legacy)) : promoted)
      throw new Error("CSAの移動元と駒種が一致しません。");
    const move =
      !source
        ? { drop: kind, to: csaSquare(to) }
        : {
            from: source,
            to: csaSquare(to),
            promote: promoted && !piece?.promoted
          };
    state = applyMove(state, move);
  }
  return state;
}

export function importKif(text: string): GameState {
  let state = initialState();
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (trimmed.startsWith("# SFEN ") && !state.history.length) {
      state = checkedStart(trimmed.slice(7));
      continue;
    }
    if (trimmed.startsWith("*") || trimmed.startsWith("#")) {
      if(trimmed.startsWith("*"))attachPendingComment(state,[trimmed.slice(1).trim()]);
      continue;
    }
    if (/^\d+\s+投了|^まで\d+手 .*（投了）/.test(trimmed)) {
      state.result??=resignResult(state.turn);
      break;
    }
    if(trimmed.startsWith("まで") || trimmed.startsWith("変化："))break;
    const move = parseKifMoveLine(state, line);
    if (!move) continue;
    if (state.result) throw new Error("終局後に指し手があります。");
    state = applyMove(state, move);
  }
  return state;
}


function applyUsiMoves(state: GameState, moves: string[]): GameState {
  return moves
    .filter(Boolean)
    .reduce((cursor, usi) => {
      const move = parseUsiMove(usi);
      if(cursor.result || moveToUsi(move)!==usi)throw new Error("SFENの手順に不正な指し手があります。");
      return applyMove(cursor, move);
    }, state);
}

function parseKifMoveLine(state: GameState, line: string): Move | null {
  const usi = line.match(/(?:^|[\s(])([PLNSGBRK]\*[1-9][a-i]|[1-9][a-i][1-9][a-i]\+?)(?:[\s)]|$)/i);
  if (usi) return parseUsiMove(usi[1]);

  const match = line.match(
    /^\s*\d+\s*[▲△]?\s*(同|[１２３４５６７８９][一二三四五六七八九])\s*([成]?[歩香桂銀金角飛玉王]|と|杏|圭|全|馬|龍|竜)([^ \t]*)/
  );
  if (!match) return null;

  const destination = match[1];
  const kind = KIF_PIECES[match[2]];
  const suffix = match[3] ?? "";
  if (!kind) return null;

  const lastTo = state.history[state.history.length - 1]?.move.to;
  const to =
    destination === "同"
      ? lastTo
      : {
          x: 9 - (FILE_NUMBERS.indexOf(destination[0]) + 1),
          y: RANK_NUMBERS.indexOf(destination[1])
        };
  if (!to || to.x < 0 || to.y < 0) return null;
  const legalMoves = generateLegalMoves(state);
  let candidates = legalMoves.filter((move) => {
    if (move.to.x !== to.x || move.to.y !== to.y) return false;
    if (suffix.includes("打")) return move.drop === kind;
    const fromPiece = move.from ? state.board[move.from.y][move.from.x] : null;
    if (fromPiece?.kind !== kind) return false;
    if (match[2].startsWith("成") && !fromPiece.promoted) return false;
    if (suffix.includes("不成") && move.promote) return false;
    if (suffix.includes("成") && !suffix.includes("不成") && !move.promote) return false;
    if (suffix.includes("直") && move.from?.x !== move.to.x) return false;
    return true;
  });
  candidates = filterKifDisambiguation(candidates, state.turn, suffix);
  return candidates[0] ?? null;
}

function exportKif(state: GameState): string {
  const lines = ["# Syogi Story Trainer KIF export"];
  if (state.initialSfen) lines.push(`# SFEN ${state.initialSfen}`);
  state.history.forEach((record, index) => {
    const mark = record.color === "black" ? "▲" : "△";
    lines.push(`${index + 1} ${mark}${record.label} (${record.usi})`);
    if (record.comment?.trim()) {
      lines.push(...record.comment.trim().split(/\r?\n/).map(line=>"*"+line));
    }
  });
  if (state.result) lines.push(`まで${state.history.length}手 ${state.result}`);
  return `${lines.join("\n")}\n`;
}

function resignResult(turn:Color) {
  return (turn==="black"?"後手":"先手")+"の勝ち（投了）";
}

function exportCsa(state: GameState): string {
  const lines = ["V2.2", "N+Syogi Story Trainer", "N-Syogi Story Trainer"];
  if (state.initialSfen) {
    const start = parseSfenPosition(state.initialSfen);
    lines.push(`'SFEN ${state.initialSfen}`);
    start.board.forEach((row, y) => {
      const rank = row.map(piece => piece
        ? `${piece.color === "black" ? "+" : "-"}${piece.promoted ? promotedCsaCode(piece.kind) : PIECE_TO_CSA[piece.kind]}`
        : " * ").join("");
      lines.push(`P${y + 1}${rank}`);
    });
    for (const color of ["black", "white"] as const) {
      const holdings = Object.entries(start.hands[color]).map(([kind, count]) =>
        `00${PIECE_TO_CSA[kind as PieceKind]}`.repeat(count)
      ).join("");
      if (holdings) lines.push(`P${color === "black" ? "+" : "-"}${holdings}`);
    }
    lines.push(start.turn === "black" ? "+" : "-");
  } else {
    lines.push("PI","+");
  }
  const promoted=new Set<string>();
  getGameStart(state).board.forEach((row,y)=>row.forEach((piece,x)=>{
    if(piece?.promoted)promoted.add(squareToCsa({x,y}));
  }));
  for (const record of state.history) {
    const sign = record.color === "black" ? "+" : "-";
    // CSA encodes the piece after moving, including earlier promotions.
    const {from,to,promote}=record.move;
    const already=from && promoted.delete(squareToCsa(from));
    promoted.delete(squareToCsa(to));
    if(promote || already)promoted.add(squareToCsa(to));
    lines.push(sign+moveToCsa({...record.move,promote:promote||already},record.piece));
    if (record.comment?.trim()) {
      lines.push(...record.comment.trim().split(/\r?\n/).map(line=>"'"+line));
    }
  }
  if (state.result?.includes("投了"))lines.push("%TORYO");
  else if(state.result?.includes("連続王手"))lines.push(state.result.startsWith("先手")?"%-ILLEGAL_ACTION":"%+ILLEGAL_ACTION");
  else if(state.result?.includes("千日手"))lines.push("%SENNICHITE");
  else if(state.result && generateLegalMoves(state).length===0)lines.push("%TSUMI");
  return `${lines.join("\n")}\n`;
}

function attachPendingComment(state: GameState, pendingComments: string[]) {
  if (pendingComments.length === 0 || state.history.length === 0) return;
  const index = state.history.length - 1;
  const record = state.history[index];
  const existing = record.comment?.trim();
  state.history[index] = {
    ...record,
    comment: [existing, ...pendingComments]
      .filter((value): value is string => Boolean(value))
      .join("\n")
  };
}

function filterKifDisambiguation(
  candidates: Move[],
  color: Color,
  suffix: string
): Move[] {
  let filtered = candidates;
  if (suffix.includes("右") || suffix.includes("左")) {
    const sorted = [...filtered].sort((left, right) => {
      const leftX = left.from?.x ?? left.to.x;
      const rightX = right.from?.x ?? right.to.x;
      return color === "black" ? rightX - leftX : leftX - rightX;
    });
    filtered = suffix.includes("右")
      ? sorted.filter((move) => (move.from?.x ?? move.to.x) === (sorted[0].from?.x ?? sorted[0].to.x))
      : sorted.filter((move) => {
          const last = sorted[sorted.length - 1];
          return (move.from?.x ?? move.to.x) === (last.from?.x ?? last.to.x);
        });
  }
  if (suffix.includes("上")) {
    filtered = filtered.filter((move) =>
      color === "black"
        ? (move.from?.y ?? move.to.y) > move.to.y
        : (move.from?.y ?? move.to.y) < move.to.y
    );
  }
  if (suffix.includes("引")) {
    filtered = filtered.filter((move) =>
      color === "black"
        ? (move.from?.y ?? move.to.y) < move.to.y
        : (move.from?.y ?? move.to.y) > move.to.y
    );
  }
  if (suffix.includes("寄")) {
    filtered = filtered.filter((move) => move.from && move.from.y === move.to.y);
  }
  return filtered.length > 0 ? filtered : candidates;
}

function moveToCsa(move: Move, piece: PieceKind): string {
  const from = move.drop ? "00" : squareToCsa(move.from!);
  const to = squareToCsa(move.to);
  const code = move.promote ? promotedCsaCode(piece) : PIECE_TO_CSA[move.drop ?? piece];
  return `${from}${to}${code}`;
}

function squareToCsa(square: { x: number; y: number }): string {
  return `${9 - square.x}${square.y + 1}`;
}

function csaSquare(text: string) {
  const file = Number(text[0]);
  const rank = Number(text[1]);
  return { x: 9 - file, y: rank - 1 };
}

function promotedCsaCode(kind: PieceKind): string {
  const map: Partial<Record<PieceKind, string>> = {
    P: "TO",
    L: "NY",
    N: "NK",
    S: "NG",
    B: "UM",
    R: "RY"
  };
  return map[kind] ?? PIECE_TO_CSA[kind];
}
