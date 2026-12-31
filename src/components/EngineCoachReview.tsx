import { useEffect, useMemo, useState } from "react";
import { candidateFeatures, legalAnswer } from "../domain/dojo";
import { progressKeys, writeJson } from "../domain/progress";
import {
  Color, GameState, Move, applyMove, describeMove, getGameStart, getPiece,
  isInCheck, moveToUsi
} from "../domain/shogi";
import { EngineLine, EngineSettings, analyzeGamePosition } from "../engine/engineClient";
import { TrainingBoard } from "./TrainingBoard";

interface PositionToReview {
  position: GameState;
  actual: Move;
  usi: string;
  ply: number;
  captureAfter: boolean;
}

interface Finding extends PositionToReview {
  candidate: Move;
  candidateLine: EngineLine;
  actualLine: EngineLine;
  gap: number;
}

function reviewPositions(state: GameState, player: Color): PositionToReview[] {
  let cursor = getGameStart(state);
  const positions: PositionToReview[] = [];
  state.history.forEach((record, index) => {
    if (record.color === player) {
      positions.push({
        position: cursor, actual: record.move, usi: record.usi, ply: index + 1,
        captureAfter: Boolean(state.history[index + 1]?.captured)
      });
    }
    cursor = applyMove(cursor, record.move);
  });
  const selected = new Map<number, PositionToReview>();
  const count = Math.min(5, positions.length);
  for (let index = 0; index < count; index++) {
    const position = positions[Math.round(index * (positions.length - 1) / Math.max(count - 1, 1))];
    selected.set(position.ply, position);
  }
  const capture = [...positions].reverse().find(position => position.captureAfter && !selected.has(position.ply));
  if (capture) selected.set(capture.ply, capture);
  return [...selected.values()];
}

function evaluation(line: EngineLine): number {
  if (line.mate) return Math.sign(line.mate) * (30_000 - Math.abs(line.mate));
  return line.scoreCp ?? 0;
}

function exactLine(lines: EngineLine[] | undefined, usi: string) {
  return lines?.slice().reverse().find(line =>
    line.pv?.[0] === usi && !line.bound && (line.scoreCp !== undefined || Boolean(line.mate))
  );
}

function formatEvaluation(line: EngineLine) {
  if (line.mate) return line.mate > 0 ? `詰みあり（${line.mate}手）` : `詰まされる（${-line.mate}手）`;
  return (line.scoreCp ?? 0) > 0 ? `+${line.scoreCp}` : String(line.scoreCp);
}

function replyLabel(position: GameState, move: Move, line: EngineLine): string | undefined {
  const usi = line.pv?.[1];
  if (!usi) return;
  const after = applyMove(position, move);
  const reply = legalAnswer(after, usi);
  if (reply) return describeMove(after, reply);
}

function nextFocus(finding: Finding): string {
  if ((finding.actualLine.mate ?? 0) < 0) {
    return "指す前に、相手の王手から自玉が詰まないか一つ確認しよう。";
  }
  if ((finding.candidateLine.mate ?? 0) > 0) {
    return "相手の玉が狭いときは、王手と相手の逃げ道を先に確認しよう。";
  }
  const after = applyMove(finding.position, finding.actual);
  const reply = finding.actualLine.pv?.[1] && legalAnswer(after, finding.actualLine.pv[1]);
  if (reply && getPiece(after.board, reply.to)) {
    return "指す前に、相手が次に取れる駒を一つ探そう。";
  }
  if (reply && isInCheck(applyMove(after, reply), finding.position.turn)) {
    return "指す前に、相手からの次の王手を一つ探そう。";
  }
  return "最初に見えた手と別の候補を一つ出し、相手の応手まで比べよう。";
}

export function EngineCoachReview({ state, player, settings, onFocus }: {
  state: GameState;
  player: Color;
  settings: EngineSettings;
  onFocus: (focus: string) => void;
}) {
  const [status, setStatus] = useState("やねうら王の準備中…");
  const [finding, setFinding] = useState<Finding>();
  const [attempt, setAttempt] = useState<Move>();
  const [showCandidate, setShowCandidate] = useState(false);
  const positions = useMemo(() => {
    try { return reviewPositions(state, player); } catch { return []; }
  }, [state, player]);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      let best: Finding | undefined;
      let errorMessage = "";
      for (const [index, entry] of positions.entries()) {
        if (!active) return;
        setStatus(`指し手を比較中（${index + 1}/${positions.length}局面）`);
        try {
          const rated = await analyzeGamePosition(entry.position, settings, 700);
          if (!active) return;
          const candidate = legalAnswer(entry.position, rated.bestmove);
          const candidateLine = exactLine(rated.info, rated.bestmove);
          if (!candidate || !candidateLine) continue;
          const played = rated.bestmove === entry.usi
            ? rated
            : await analyzeGamePosition(entry.position, settings, 700, entry.usi);
          if (!active) return;
          const actualLine = exactLine(played.info, entry.usi);
          if (!actualLine || played.bestmove !== entry.usi) continue;
          const gap = evaluation(candidateLine) - evaluation(actualLine);
          if (!best || gap > best.gap) best = { ...entry, candidate, candidateLine, actualLine, gap };
        } catch (error) {
          errorMessage = error instanceof Error ? error.message : String(error);
          break;
        }
      }
      if (!active) return;
      setFinding(best);
      if (best) {
        const focus = nextFocus(best);
        try {
          writeJson(progressKeys.nextGameFocus, focus);
        } catch {
          // The advice is still available in this session.
        }
        onFocus(focus);
        setStatus(errorMessage ? "比較できた局面から選びました。" : "");
      } else {
        setStatus(errorMessage || "やねうら王で比較できる評価が得られませんでした。");
      }
    }, 0);
    return () => { active = false; clearTimeout(timer); };
  }, [positions, settings, onFocus]);

  return (
    <section className="panel playCoach" aria-label="やねうら王の感想戦">
      <div className="panelTitle">やねうら王の感想戦</div>
      {status && <p role="status">{status}</p>}
      {finding && (
        <>
          <p><strong>{finding.ply}手目を指し直す</strong>　指す前の盤面で、相手の次の一手まで考えてみましょう。</p>
          <TrainingBoard state={attempt ? applyMove(finding.position, attempt) : finding.position}
            onMove={setAttempt} disabled={Boolean(attempt)}
            guideMove={showCandidate && !attempt ? finding.candidate : undefined} />
          {attempt && <p role="status">
            {moveToUsi(attempt) === moveToUsi(finding.candidate)
              ? "やねうら王が選んだ候補と同じ手です。"
              : `試した手は${describeMove(finding.position, attempt)}。相手の応手を考えて、候補手と比べてみましょう。`}
          </p>}
          <button className="dojoBtn" onClick={() => setShowCandidate(value => !value)}>
            {showCandidate ? "比較を閉じる" : "実戦手と候補手を比べる"}
          </button>
          {showCandidate && <>
            <p>実戦手 {describeMove(finding.position, finding.actual)}（{formatEvaluation(finding.actualLine)}） ／
              候補手 {describeMove(finding.position, finding.candidate)}（{formatEvaluation(finding.candidateLine)}）</p>
            <p>やねうら王が読んだ相手の次の手：実戦手には {replyLabel(finding.position, finding.actual, finding.actualLine) ?? "応手の表示なし"} ／
              候補手には {replyLabel(finding.position, finding.candidate, finding.candidateLine) ?? "応手の表示なし"}</p>
            <p>{candidateFeatures(finding.position, finding.candidate)} 評価は指した側から見た短時間探索の目安です。</p>
          </>}
          <p><strong>次の対局で意識すること</strong><br />{nextFocus(finding)}</p>
        </>
      )}
          {attempt && <button className="dojoBtn" onClick={() => setAttempt(undefined)}>別の手を試す</button>}
    </section>
  );
}
