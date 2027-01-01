import { useEffect, useState } from "react";
import { handicapOptions } from "../domain/handicap";
import presets from "../data/engine-presets.json";
import releaseManifest from "../data/release-manifest.json";
import {
  EngineCandidate,
  EngineSettings,
  defaultEngineSettings,
  discoverEngines,
  isEngineBridgeAvailable,
  saveLocalEngineSettings,
  testEngine
} from "../engine/engineClient";

interface SettingsPanelProps {
  settings: EngineSettings;
  onSettingsChange: (settings: EngineSettings) => void;
}

export function SettingsPanel({
  settings,
  onSettingsChange
}: SettingsPanelProps) {
  const [draft, setDraft] = useState<EngineSettings>(settings);
  const [candidates, setCandidates] = useState<EngineCandidate[]>([]);
  const [message, setMessage] = useState<string>("");
  const [details, setDetails] = useState<string[]>([]);
  const [statusSeverity, setStatusSeverity] = useState<string | undefined>();
  const [testing, setTesting] = useState(false);
  const [distributionMode, setDistributionMode] = useState(
    () => {
      try { return localStorage.getItem("syogi-story-trainer.distribution-mode") ?? "external"; }
      catch { return "external"; }
    }
  );

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  const update = <K extends keyof EngineSettings>(
    key: K,
    value: EngineSettings[K]
  ) => setDraft((current) => ({ ...current, [key]: value }));

  const applyPreset = (presetId: string) => {
    const preset = presets[presetId as keyof typeof presets];
    if (!preset) return;
    setDraft((current) => ({
      ...current,
      preset: presetId,
      threads: preset.threads,
      hashMB: preset.hashMB,
      moveTimeMs: preset.moveTimeMs,
      multiPV: preset.multiPV,
      ponder: preset.ponder,
      randomness: "randomness" in preset ? Number(preset.randomness) : current.randomness
    }));
  };

  const handleSave = () => {
    const normalized = normalizeSettings(draft);
    onSettingsChange(normalized);
    try { saveLocalEngineSettings(normalized); }
    catch {
      setDetails([]);
      setMessage("この画面に適用しました。端末に設定を保存できません。");
      setStatusSeverity("warning");
      return;
    }
    setMessage("設定を保存しました。");
    setDetails([]);
    setStatusSeverity("success");
  };

  const handleDiscover = async () => {
    const found = await discoverEngines();
    setCandidates(found);
    setMessage(
      found.length > 0
        ? `${found.length}件の候補を見つけました。`
        : "候補を自動取得できませんでした。パスを直接入力してください。"
    );
    setDetails([]);
    setStatusSeverity(found.length > 0 ? "success" : "warning");
  };

  const handleTest = async () => {
    setTesting(true);
    setMessage("");
    setDetails([]);
    try {
      const result = await testEngine(normalizeSettings(draft));
      setMessage(result.message);
      setDetails(result.details);
      setStatusSeverity(result.severity);
      if (result.settings) {
        setDraft(result.settings);
        onSettingsChange(result.settings);
      }
    } catch (error) {
      setMessage("接続テストでエラーが発生しました。");
      setDetails([error instanceof Error ? error.message : String(error)]);
      setStatusSeverity("error");
    } finally {
      setTesting(false);
    }
  };

  const handleUpdateCheck = () => {
    setMessage(`更新確認: 最新マニフェストは v${releaseManifest.version} です。`);
    setDetails([releaseManifest.notes, `公開日: ${releaseManifest.pubDate}`]);
    setStatusSeverity("success");
  };

  const pickCandidate = (candidate: EngineCandidate) => {
    const next = {
      ...draft,
      enginePath: candidate.path,
      workingDirectory: candidate.workingDirectory,
      evalDirectory: `${candidate.workingDirectory}\\eval`
    };
    setDraft(next);
  };

  const updateDistributionMode = (mode: string) => {
    setDistributionMode(mode);
    try { localStorage.setItem("syogi-story-trainer.distribution-mode", mode); }
    catch { setMessage("端末に配布モードを保存できません。"); setStatusSeverity("warning"); }
  };

  const setupChecks = [
    {
      label: "やねうら王 .exe",
      ok: draft.enginePath.trim().toLowerCase().endsWith(".exe")
    },
    {
      label: "作業ディレクトリ",
      ok: draft.workingDirectory.trim().length > 0
    },
    {
      label: "評価ファイル eval/nn.bin",
      ok: Boolean(draft.evalDirectory?.trim())
    },
    {
      label: "接続テスト",
      ok: draft.connectionStatus === "ok"
    }
  ];

  const isDesktop = isEngineBridgeAvailable();

  return (
    <section className="panel settingsPanel">
      <div className="panelTitle">エンジン設定</div>
      <div className="settingsGrid">
        {isDesktop && (
          <label>
            エンジン実行ファイル
            <input
              value={draft.enginePath}
              onChange={(event) => update("enginePath", event.target.value)}
              placeholder={defaultEngineSettings.enginePath}
            />
          </label>
        )}
        {isDesktop && (
          <label>
            作業ディレクトリ
            <input
              value={draft.workingDirectory}
              onChange={(event) => update("workingDirectory", event.target.value)}
              placeholder={defaultEngineSettings.workingDirectory}
            />
          </label>
        )}
        {isDesktop && (
          <label>
            評価関数フォルダ
            <input
              value={draft.evalDirectory ?? ""}
              onChange={(event) => update("evalDirectory", event.target.value)}
              placeholder={defaultEngineSettings.evalDirectory}
            />
          </label>
        )}
        <label>
          プリセット
          <select
            value={draft.preset}
            onChange={(event) => applyPreset(event.target.value)}
          >
            {Object.entries(presets).map(([id, preset]) => (
              <option value={id} key={id}>
                {preset.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          思考時間 ms
          <input
            type="number"
            min={100}
            max={30000}
            value={draft.moveTimeMs}
            onChange={(event) =>
              update("moveTimeMs", Number(event.target.value))
            }
          />
        </label>
        {isDesktop && (
          <label>
            Threads
            <input
              type="number"
              min={1}
              max={16}
              value={draft.threads}
              onChange={(event) => update("threads", Number(event.target.value))}
            />
          </label>
        )}
        {isDesktop && (
          <label>
            Hash MB
            <input
              type="number"
              min={16}
              max={4096}
              value={draft.hashMB}
              onChange={(event) => update("hashMB", Number(event.target.value))}
            />
          </label>
        )}
        <label>
          MultiPV
          <input
            type="number"
            min={1}
            max={8}
            value={draft.multiPV}
            onChange={(event) => update("multiPV", Number(event.target.value))}
          />
        </label>
        <label>
          練習CPUゆらぎ
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={draft.randomness}
            onChange={(event) => update("randomness", Number(event.target.value))}
          />
        </label>
        <label>
          キャラクター棋風
          <select
            value={draft.characterStyle}
            onChange={(event) =>
              update("characterStyle", event.target.value as EngineSettings["characterStyle"])
            }
          >
            <option value="balanced">バランス</option>
            <option value="attack">攻め重視</option>
            <option value="defense">守り重視</option>
          </select>
        </label>
        <label>
          駒落ち
          <select
            value={draft.handicap}
            onChange={(event) =>
              update("handicap", event.target.value as EngineSettings["handicap"])
            }
          >
            {handicapOptions.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
        <label className="settingsCheckbox">
          <input
            type="checkbox"
            checked={draft.ponder}
            onChange={(event) => update("ponder", event.target.checked)}
          />
          Ponderを使う
        </label>
        <label className="settingsCheckbox">
          <input
            type="checkbox"
            checked={draft.lightweightEval}
            onChange={(event) => update("lightweightEval", event.target.checked)}
          />
          対局中の軽量評価
        </label>
        <label className="settingsCheckbox">
          <input
            type="checkbox"
            checked={draft.showHintsDuringGame}
            onChange={(event) => update("showHintsDuringGame", event.target.checked)}
          />
          対局中ヒント
        </label>
        <label className="settingsCheckbox">
          <input
            type="checkbox"
            checked={draft.showEvalDuringGame}
            onChange={(event) => update("showEvalDuringGame", event.target.checked)}
          />
          対局中の形勢表示
        </label>
        <label className="settingsCheckbox">
          <input
            type="checkbox"
            checked={draft.reuseEngineProcess}
            onChange={(event) => update("reuseEngineProcess", event.target.checked)}
          />
          エンジン常駐/再利用
        </label>
        <label className="settingsCheckbox">
          <input
            type="checkbox"
            checked={draft.autoQuitEngine}
            onChange={(event) => update("autoQuitEngine", event.target.checked)}
          />
          終了時にquit送信
        </label>
      </div>

      <div className="toolbar">
        {isDesktop && <button onClick={handleDiscover}>候補を探す</button>}
        <button onClick={handleTest} disabled={testing}>
          {testing ? "テスト中" : "接続テスト"}
        </button>
        <button onClick={handleSave}>保存</button>
      </div>

      <div className={`statusBox success`}>
        <strong>
          {isDesktop
            ? "Tauri実行中: やねうら王を起動できます。"
            : "ブラウザ版はやねうら王 Wasm で対局・検討できます。"}
        </strong>
      </div>

      {candidates.length > 0 && (
        <div className="candidateList">
          {candidates.slice(0, 8).map((candidate) => (
            <button key={candidate.path} onClick={() => pickCandidate(candidate)}>
              <strong>{candidate.label}</strong>
              <span>{candidate.path}</span>
            </button>
          ))}
        </div>
      )}

      {message && (
        <div className={`statusBox ${statusSeverity ?? draft.connectionStatus ?? "unknown"}`}>
          <strong>{message}</strong>
          {details.length > 0 && (
            <ul>
              {details.map((detail) => (
                <li key={detail}>{detail}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {isDesktop && (
        <div className="distributionSection">
          <h3>初回設定ウィザード</h3>
          <ol className="setupChecklist">
            {setupChecks.map((item) => (
              <li className={item.ok ? "done" : ""} key={item.label}>
                <span>{item.ok ? "完了" : "未完了"}</span>
                <strong>{item.label}</strong>
              </li>
            ))}
          </ol>
          <p className="muted">
            上から順に設定し、「接続テスト」が完了すれば対局・検討・レビューでやねうら王を使えます。
          </p>
        </div>
      )}

      {isDesktop && <div className="distributionSection">
        <h3>配布準備</h3>
        <div className="segmented">
          <button
            className={distributionMode === "external" ? "active" : ""}
            onClick={() => updateDistributionMode("external")}
          >
            外部指定版
          </button>
          <button
            className={distributionMode === "bundled" ? "active" : ""}
            onClick={() => updateDistributionMode("bundled")}
          >
            エンジン同梱版
          </button>
        </div>
        <p className="muted">
          Windows向けインストーラは <code>build-windows.bat</code> で作成します。
          生成物は <code>src-tauri/target/release/bundle</code> に出力されます。
        </p>
        <p className="muted">
          署名は <code>scripts/sign-windows.ps1</code>、
          更新マニフェストは <code>release/latest.json</code>、
          リリース確認は <code>RELEASE_CHECKLIST.md</code> に整理しています。
        </p>
        <button className="ghostAction" onClick={handleUpdateCheck}>
          更新確認
        </button>
      </div>}

      <div className="distributionSection">
        <h3>ライセンス表示</h3>
        <p className="muted">
          {isDesktop && "デスクトップ版で使うエンジン実行ファイルと評価フォルダは、上の設定から指定できます。"}
          <a href={`${import.meta.env.BASE_URL}yaneuraou/SOURCE.md`}>
            ブラウザ版やねうら王のライセンスと対応ソース
          </a>
        </p>
        {!isDesktop && import.meta.env.MODE==="pages" && <>
          <p><a href={`${import.meta.env.BASE_URL}THIRD_PARTY_NOTICES.txt`}>同梱ライブラリの利用条件</a></p>
          <p><a href={`${import.meta.env.BASE_URL}yaneuraou/EVAL-LICENSE.txt`}>評価データの利用条件</a></p>
        </>}
      </div>
      {!isDesktop && <div className="distributionSection">
        <h3>道場の対局ルール</h3>
        <p>同じ盤面・持ち駒・手番が4回生じると千日手で終了し、連続王手なら王手を続けた側が負けます。入玉の宣言勝ち、持将棋の点数判定、時計による裁定は扱いません。</p>
        <h3>この端末に残るもの</h3>
        <p>設定、稽古の結果、道場の中断局面、感想戦や復習の記録は、このブラウザに保存します。名前や連絡先は不要です。通常対局を残すときは「JSON保存」を使ってください。</p>
        <p>共用端末では別のブラウザプロフィールを使いましょう。サイトデータの削除で記録が消えます。保存した棋譜ファイルは別に残ります。</p>
      </div>}
    </section>
  );
}

function normalizeSettings(settings: EngineSettings): EngineSettings {
  const workingDirectory =
    settings.workingDirectory.trim() || deriveWorkingDirectory(settings.enginePath);
  return {
    ...settings,
    workingDirectory,
    evalDirectory: settings.evalDirectory?.trim() || `${workingDirectory}\\eval`,
    threads: clampNumber(settings.threads, 1, 16),
    hashMB: clampNumber(settings.hashMB, 16, 4096),
    moveTimeMs: clampNumber(settings.moveTimeMs, 100, 30000),
    multiPV: clampNumber(settings.multiPV, 1, 8),
    randomness: clampFloat(settings.randomness, 0, 1)
  };
}

function deriveWorkingDirectory(path: string): string {
  const normalized = path.replaceAll("/", "\\");
  const index = normalized.lastIndexOf("\\");
  return index >= 0 ? normalized.slice(0, index) : "";
}

function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

function clampFloat(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}
