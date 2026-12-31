import openingBook from "../data/opening-book.json";
import { MoveRecord } from "./shogi";

export interface OpeningLine {
  id: string;
  name: string;
  strategy: string;
  moves: string[];
  notes: string[];
}

export interface OpeningMatch {
  line: OpeningLine;
  matchedMoves: number;
  nextMove?: string;
  nextNote?: string;
  deviatedAt?: number;
}

const lines = openingBook as OpeningLine[];

export function matchOpening(history: MoveRecord[]): OpeningMatch | null {
  const blackMoves = history
    .filter((record) => record.color === "black")
    .map((record) => record.usi);
  if (blackMoves.length === 0) return null;

  const matches = lines
    .map((line) => {
      let matchedMoves = 0;
      for (let index = 0; index < blackMoves.length; index += 1) {
        if (line.moves[index] !== blackMoves[index]) break;
        matchedMoves += 1;
      }
      return {
        line,
        matchedMoves,
        nextMove: line.moves[matchedMoves],
        nextNote: line.notes[matchedMoves],
        deviatedAt:
          matchedMoves < blackMoves.length && matchedMoves < line.moves.length
            ? matchedMoves + 1
            : undefined
      };
    })
    .sort((left, right) => right.matchedMoves - left.matchedMoves);

  return matches[0]?.matchedMoves > 0 ? matches[0] : null;
}

export function detectStrategy(history: MoveRecord[]): string {
  const match = matchOpening(history);
  if (match) return match.line.strategy;

  const hasRookSwing = history.some((record) =>
    record.color === "black" && ["2h6h", "2h5h", "2h7h"].includes(record.usi)
  );
  if (hasRookSwing) return "振り飛車";
  const pushedRookPawn = history.some((record) => record.color === "black" && record.usi === "2g2f");
  return pushedRookPawn ? "居飛車" : "未判定";
}

export function openingNoteForMove(history: MoveRecord[], ply: number): string | undefined {
  const before = history.slice(0, Math.max(0, ply - 1));
  const record = history[ply - 1];
  if (!record || record.color !== "black") return undefined;
  const match = matchOpening(before);
  if (!match?.nextMove) return undefined;
  if (record.usi === match.nextMove) return undefined;
  return `${match.line.name}では ${match.nextMove} が目安です。実戦は ${record.usi} なので、${match.line.strategy}の方針から少し外れました。`;
}

export function openingLines(): OpeningLine[] {
  return lines;
}
