import { useEffect, useMemo, useState } from "react";
import { legalAnswer } from "../domain/dojo";
import { progressKeys, writeJson } from "../domain/progress";
import {
  Color, GameState, Move, applyMove, describeMove, getGameStart, getPiece,
  isInCheck, moveToUsi
} from "../domain/shogi";
import { EngineLine, EngineSettings, analyzeGamePosition, isEngineBridgeAvailable } from "../engine/engineClient";
import { getBrowserEngineStatus, startBrowserEngine } from "../engine/browserEngine";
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
  candidateLine?: EngineLine;
  actualLine?: EngineLine;
  gap?: number;
}

function featuredFinding(findings: Finding[]): Finding | undefined {
  return findings.reduce<Finding | undefined>((best, item) =>
    !best || (item.gap ?? -Infinity) > (best.gap ?? -Infinity) ? item : best, undefined);
}

function reviewPositions(state: GameState): PositionToReview[] {
  let cursor = getGameStart(state);
  const positions: PositionToReview[] = [];
  state.history.forEach((record, index) => {
    positions.push({
      position: cursor, actual: record.move, usi: record.usi, ply: index + 1,
      captureAfter: Boolean(state.history[index + 1]?.captured)
    });
    cursor = applyMove(cursor, record.move);
  });
  return positions;
}

function samplePositions(positions: PositionToReview[]): PositionToReview[] {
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

function exactLine(lines: EngineLine[] | undefined, usi: string) {
  return lines?.slice().reverse().find(line =>
    line.pv?.[0] === usi && !line.bound && (line.scoreCp !== undefined || Boolean(line.mate))
  );
}

function formatEvaluation(line: EngineLine) {
  if (line.mate) return line.mate > 0 ? `詰みあり（${line.mate}手）` : `詰まされる（${-line.mate}手）`;
  return (line.scoreCp ?? 0) > 0 ? `+${line.scoreCp}` : String(line.scoreCp);
}

function replyLabel(position: GameState, move: Move, line?: EngineLine): string | undefined {
  const usi = line?.pv?.[1];
  if (!usi) return;
  const after = applyMove(position, move);
  const reply = legalAnswer(after, usi);
  if (reply) return describeMove(after, reply);
}

function nextFocus(finding: Finding): string {
  if ((finding.actualLine?.mate ?? 0) < 0) {
    return "指す前に、相手の王手から自玉が詰まないか一つ確認しよう。";
  }
  if ((finding.candidateLine?.mate ?? 0) > 0) {
    return "相手の玉が狭いときは、王手と相手の逃げ道を先に確認しよう。";
  }
  const after = applyMove(finding.position, finding.actual);
  const reply = finding.actualLine?.pv?.[1] && legalAnswer(after, finding.actualLine.pv[1]);
  if (reply && getPiece(after.board, reply.to)) {
    return "指す前に、相手が次に取れる駒を一つ探そう。";
  }
  if (reply && isInCheck(applyMove(after, reply), finding.position.turn)) {
    return "指す前に、相手からの次の王手を一つ探そう。";
  }
  return "最初に見えた手と別の候補を一つ出し、相手の応手まで比べよう。";
}

export function EngineCoachReview({ state, player, settings, onFocus, onClose }: {
  state: GameState;
  player: Color;
  settings: EngineSettings;
  onFocus: (focus: string) => void;
  onClose: () => void;
}) {
  const positions = useMemo(() => reviewPositions(state), [state]);
  const samples = useMemo(() => samplePositions(positions.filter(entry => entry.position.turn === player)), [positions, player]);
  const [running, setRunning] = useState(samples.length > 0);
  const [status, setStatus] = useState(samples.length ? "やねうら王の準備中…" : "比較できる自分の指し手がありません。");
  const [findings, setFindings] = useState<Finding[]>([]);
  const [ply, setPly] = useState<number>();
  const [showCandidate, setShowCandidate] = useState(false);
  const [branch, setBranch] = useState<GameState>();
  const entry = ply === undefined ? undefined : positions[ply - 1];
  const finding = findings.find(item => item.ply === ply);
  const featured = featuredFinding(findings);
  const showingCandidate = showCandidate && Boolean(finding);
  const displayed = branch ?? (entry
    ? applyMove(entry.position, showingCandidate && finding ? finding.candidate : entry.actual)
    : state);
  const advice = finding ? nextFocus(finding) : "指す前に別の候補を一つ挙げて、相手の応手を考えよう。";

  useEffect(() => {
    if (!running) return;
    let active = true;
    const timer = setTimeout(async () => {
      const evaluated: Finding[] = [];
      let errorMessage = "";
      for (const [index, position] of samples.entries()) {
        if (!active) return;
        setStatus(`指し手を比較中（${index + 1}/${samples.length}局面）`);
        try {
          const rated = await analyzeGamePosition(position.position, settings, 700);
          if (!active) return;
          const candidate = legalAnswer(position.position, rated.bestmove);
          const candidateLine = exactLine(rated.info, rated.bestmove);
          if (!candidate) continue;

          const item: Finding = { ...position, candidate, candidateLine };
          evaluated.push(item);
          const played = rated.bestmove === position.usi
            ? rated
            : await analyzeGamePosition(position.position, settings, 700, position.usi);
          if (!active) return;
          item.actualLine = played.bestmove === position.usi ? exactLine(played.info, position.usi) : undefined;
          const actual = item.actualLine;
          if (candidateLine && actual && Number.isInteger(candidateLine.depth) && candidateLine.depth === actual.depth
              && candidateLine.mate === undefined && actual.mate === undefined
              && Number.isFinite(candidateLine.scoreCp) && Number.isFinite(actual.scoreCp)) {
            item.gap = candidateLine.scoreCp! - actual.scoreCp!;
          }
        } catch (error) {
          errorMessage = error instanceof Error ? error.message : String(error);
          break;
        }
      }
      if (!active) return;
      setFindings(evaluated);
      setRunning(false);
      const best = featuredFinding(evaluated);
      if (best) {
        const focus = nextFocus(best);
        try {
          writeJson(progressKeys.nextGameFocus, focus);
        } catch {
          // The advice is still available in this session.
        }
        onFocus(focus);
      }
      setStatus(errorMessage ? `解析を完了できませんでした。 ${errorMessage}`
        : best ? "" : "やねうら王で比較できる評価が得られませんでした。");
    }, 0);
    return () => { active = false; clearTimeout(timer); };
  }, [running, samples, settings, onFocus]);

  const openPly = (next?: number) => {
    setPly(next);
    setShowCandidate(false);
    setBranch(undefined);
  };

  return (
    <section className="coachReview" data-candidate-board={showingCandidate && !branch || undefined} aria-label="やねうら王の感想戦">
      <header className="coachReviewHeader">
        <div>
          <h1>やねうら王の感想戦</h1>
          <p>{branch ? `${ply}手目から指し直し` : entry ? `${ply} / ${positions.length}手目` : state.result}</p>
        </div>
        <button onClick={onClose}>対局へ戻る</button>
      </header>
      <p className="reviewBoardMode" aria-live="polite">
        {branch ? `指し直し・${branch.history.length - (entry?.position.history.length ?? 0)}手`
          : entry ? showingCandidate ? "候補手を表示中" : "実戦手を表示中" : "終局の盤面"}
      </p>
      <TrainingBoard key={ply ?? "end"} state={displayed} onMove={move => setBranch(current => current && applyMove(current, move))}
        disabled={!branch || Boolean(branch.result)} flipped={player === "white"} compact />
      {entry ? (
        <>
          <div className="reviewMoveCards" role="group" aria-label="実戦手と候補手">
            <button aria-pressed={!branch && !showingCandidate} onClick={() => openPly(ply)}>
              <span>実戦手</span>
              <strong>{describeMove(entry.position, entry.actual)}</strong>
              <span>{finding?.actualLine ? formatEvaluation(finding.actualLine) : "評価なし"}</span>
              <small>AIの応手：{replyLabel(entry.position, entry.actual, finding?.actualLine) ?? "表示なし"}</small>
            </button>
            <button disabled={!finding} aria-pressed={!branch && showingCandidate} onClick={() => {
              setBranch(undefined);
              setShowCandidate(true);
            }}>
              <span>AIの候補手</span>
              <strong>{finding ? describeMove(entry.position, finding.candidate) : "候補なし"}</strong>
              {finding && <>
                <span>{finding.candidateLine ? formatEvaluation(finding.candidateLine) : "評価なし"}</span>
                <small>AIの応手：{replyLabel(entry.position, finding.candidate, finding.candidateLine) ?? "表示なし"}</small>
              </>}
            </button>
          </div>
          {!branch && finding && (
            <p className="reviewComparisonNote">
              {finding.usi === moveToUsi(finding.candidate) ? "実戦手と候補手は同じ手です。"
                : finding.gap === undefined ? "比較できる評価値が得られていません。盤面で次の応手を考えてみよう。"
                : Math.abs(finding.gap) <= 35 && !finding.actualLine?.mate && !finding.candidateLine?.mate
                  ? "短時間解析では評価はほぼ同じです。" : "評価は指した側から見た短時間解析の目安です。"}
            </p>
          )}
          {branch ? (
            <div className="reviewPlyControls">
              <button onClick={() => setBranch(entry.position)}>初めから試す</button>
              <button className="reviewPrimary" onClick={() => openPly(ply)}>元の棋譜に戻る</button>
            </div>
          ) : (
            <button className="reviewPrimary" onClick={() => setBranch(entry.position)}>この局面から指し直す</button>
          )}
          {!branch && <div className="reviewPlyControls">
            <button disabled={entry.ply <= 1} onClick={() => openPly(entry.ply - 1)}>前の手</button>
            <button disabled={entry.ply >= positions.length} onClick={() => openPly(entry.ply + 1)}>次の手</button>
            <button onClick={() => openPly()}>終局の盤面</button>
          </div>}
          <p className="reviewAdvice"><strong>次の対局で意識すること</strong><br />{advice}</p>
        </>
      ) : (
        <>
          {featured && <button className="reviewPrimary" onClick={() => openPly(featured.ply)}>感想戦を始める</button>}
          {positions.length > 0 && <button onClick={() => openPly(positions.length)}>棋譜を手で振り返る</button>}
        </>
      )}
      {status && <p role="status" className="reviewComparisonNote">{status}</p>}
      {running && <button onClick={() => {
        setRunning(false);
        setStatus("解析を中止しました。棋譜は手で振り返れます。");
      }}>解析を中止</button>}
      {!running && status && samples.length > 0 && <button onClick={() => {
        if (!isEngineBridgeAvailable() && getBrowserEngineStatus().phase === "failed") {
          void startBrowserEngine(true).catch(() => {});
        }
        setStatus("やねうら王の準備中…");
        setRunning(true);
      }}>解析を再試行</button>}
    </section>
  );
}
