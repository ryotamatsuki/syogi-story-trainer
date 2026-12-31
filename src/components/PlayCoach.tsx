import { useState } from "react";
import { candidateFeatures, legalAnswer } from "../domain/dojo";
import { GameState, Move, describeMove, squareLabel } from "../domain/shogi";
import { EngineSettings, requestBestMove } from "../engine/engineClient";

export function PlayCoach({ position, settings, prompt }: {
  position: GameState;
  settings: EngineSettings;
  prompt: string;
}) {
  const [step, setStep] = useState(0);
  const [candidate, setCandidate] = useState<Move>();
  const [source, setSource] = useState("");
  const [busy, setBusy] = useState(false);

  async function showPiece() {
    setBusy(true);
    try {
      const result = await requestBestMove(position, {
        ...settings,
        moveTimeMs: Math.min(settings.moveTimeMs, 500),
        multiPV: 1
      });
      const move = legalAnswer(position, result.bestmove);
      setCandidate(move);
      setSource(result.source === "usi" ? "やねうら王の候補" : "練習 CPU の候補");
    } catch {
      setCandidate(undefined);
    } finally {
      setStep(2);
      setBusy(false);
    }
  }

  return (
    <section className="panel playCoach" aria-label="対局コーチのヒント">
      <div aria-live="polite">
        {step > 0 && <p>{prompt}</p>}
        {step === 2 && (
          <p>{candidate
            ? candidate.from
              ? `候補につながる駒は ${squareLabel(candidate.from)} にあります。`
              : "候補は持ち駒を使う手です。"
            : "候補を取得できませんでした。相手の次の一手を考えてみましょう。"}</p>
        )}
        {step === 3 && candidate && (
          <p><strong>{source}：{describeMove(position, candidate)}</strong><br />
            {candidateFeatures(position, candidate)}</p>
        )}
      </div>
      {step === 0 && <button className="dojoBtn" onClick={() => setStep(1)}>考え方のヒント</button>}
      {step === 1 && <button className="dojoBtn" disabled={busy} onClick={() => void showPiece()}>
        {busy ? "候補を確認中…" : "見るべき駒を教えて"}
      </button>}
      {step === 2 && candidate && <button className="dojoBtn" onClick={() => setStep(3)}>候補手を表示</button>}
    </section>
  );
}
