import { useMoveEffect, moveEffectsEnabled, saveMoveEffects } from "./components/moveEffects";
import type { ChangeEvent } from "react";
import { lazy, Suspense, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Board } from "./components/Board";
import { AnalysisPanel } from "./components/AnalysisPanel";
import { AssetPanel } from "./components/AssetPanel";
import { LessonPanel } from "./components/LessonPanel";
import { MoveList } from "./components/MoveList";
import { PieceStand } from "./components/PieceStand";
import { PromotionDialog } from "./components/PromotionDialog";
import { ReviewPanel } from "./components/ReviewPanel";
import { SettingsPanel } from "./components/SettingsPanel";
import { StoryPanel } from "./components/StoryPanel";
import { TsumePanel } from "./components/TsumePanel";
import characters from "./data/characters.json";
import { assets } from "./data/assets";
import {
  Color,
  GameState,
  Move,
  PieceKind,
  Square,
  applyMove,
  colorLabels,
  generateLegalMoves,
  explainMoveRestriction,
  getPiece,
  initialState,
  isInCheck,
  legalDropsForPiece,
  legalMovesForSquare,
  materialScore,
  pieceText,
  toSfen,
  undoLastMove
} from "./domain/shogi";
import { downloadGameFile, importGameFileContent, importSfen } from "./domain/gameFormats";
import { hasUnsavedProgress, progressKeys, readJson, recordGameResult, subscribeToProgress, retryUnsavedProgress } from "./domain/progress";
import { handicapOptions, startHandicapGame } from "./domain/handicap";
import {
  EngineSettings,
  bestMoveResultToMove,
  chooseFallbackMove,
  findEasyEngineMove,
  isEngineBridgeAvailable,
  loadLocalEngineSettings,
  requestBestMove,
  saveLocalEngineSettings
} from "./engine/engineClient";

import { getBrowserEngineStatus, startBrowserEngine, subscribeBrowserEngine } from "./engine/browserEngine";

const HasamiPanel = lazy(() => import("./components/HasamiPanel").then(m=>({default:m.HasamiPanel})));
const DojoPanel = lazy(() => import("./components/DojoPanel").then(m=>({default:m.DojoPanel})));
const PlayCoach = lazy(() => import("./components/PlayCoach").then(m => ({ default: m.PlayCoach })));
const EngineCoachReview = lazy(() => import("./components/EngineCoachReview").then(m => ({ default: m.EngineCoachReview })));

type View =
  | "dojo"
  | "dojo-review"
  | "hasami"
  | "play"
  | "story"
  | "lesson"
  | "tsume"
  | "review"
  | "analysis"
  | "assets"
  | "settings";
type PlayMode = "cpu" | "human";

const cpuDifficulties = [
  { id: "intro", label: "入門", description: "練習 CPU が指します。" },
  { id: "easy", label: "やさしい", description: "やねうら王が、最善手に近い別の手を優先します。" },
  { id: "normal", label: "標準", description: "やねうら王が、探索で見つけた最善手を指します。" },
  { id: "strong", label: "強い", description: "やねうら王がじっくり読みます。応手まで通常より時間がかかります。" }
] as const;
type CpuDifficulty = typeof cpuDifficulties[number]["id"];

interface PendingPromotion {
  moves: Move[];
  piece: string;
}

export default function App() {
  const [view, setView] = useState<View>(() => {const mode=new URLSearchParams(window.location.search).get("mode");return mode==="hasami"?"hasami":mode==="learn"?"dojo":"play";});
  const [mobileMore,setMobileMore]=useState(false);
  const [hasamiBack,setHasamiBack]=useState<View>("play");
  const openHasami=()=>{if(view!=="hasami")setHasamiBack(view);setView("hasami");setMobileMore(false);window.scrollTo(0,0);};
  const [state, setState] = useState(() => initialState());
  const [playMode, setPlayMode] = useState<PlayMode>("cpu");
  const [cpuDifficulty, setCpuDifficulty] = useState<CpuDifficulty>("normal");
  const [coachEnabled, setCoachEnabled] = useState(false);
  const [gameSetup, setGameSetup] = useState({
    mode: "cpu" as PlayMode,
    color: "black" as Color,
    difficulty: "normal" as CpuDifficulty,
    handicap: "none" as EngineSettings["handicap"]
  });
  const [activeHandicap, setActiveHandicap] = useState<EngineSettings["handicap"]>("none");
  const setupDialog = useRef<HTMLDialogElement>(null);
  const resignDialog = useRef<HTMLDialogElement>(null);
  const [nextGameFocus, setNextGameFocus] = useState(() => readJson(progressKeys.nextGameFocus, ""));
  const [humanColor, setHumanColor] = useState<Color>("black");
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [selectedDrop, setSelectedDrop] = useState<PieceKind | null>(null);
  const [pendingPromotion, setPendingPromotion] =
    useState<PendingPromotion | null>(null);
  const [engineSettings, setEngineSettings] = useState<EngineSettings>(() =>
    loadLocalEngineSettings()
  );
  const [cpuThinking, setCpuThinking] = useState(false);
  const unsaved = useSyncExternalStore(subscribeToProgress, hasUnsavedProgress);
  const browserEngine = useSyncExternalStore(subscribeBrowserEngine, getBrowserEngineStatus);
  const browserRuntime = !isEngineBridgeAvailable();
  useEffect(() => {
    if (browserRuntime && view!=="hasami") void startBrowserEngine().catch(() => {});
  }, [browserRuntime,view]);
  const [notice, setNotice] = useState("");
  const [sfenText, setSfenText] = useState("");
  const [returnToStory, setReturnToStory] = useState(false);
  const [boginFromStory,setBoginFromStory]=useState(false);
  const [effectsEnabled, setEffectsEnabled] = useState(moveEffectsEnabled);
  const { active: mateEffect, play: playMateEffect } = useMoveEffect(750);
  const [requestedLessonId, setRequestedLessonId] = useState<string | undefined>();
  const gameFileInputRef = useRef<HTMLInputElement | null>(null);
  const cpuInFlightRef = useRef(false);
  const cpuRequestSeqRef = useRef(0);
  const openedReviewFor = useRef<GameState | undefined>(undefined);

  const guide = characters[0];
  const dialogue = state.result
    ? state.result.includes(colorLabels[humanColor])
      ? guide.dialogues.win
      : guide.dialogues.lose
    : isInCheck(state, state.turn)
      ? "王手です。王様を安全にする手を探しましょう。"
      : guide.dialogues.start;

  const legalTargets = useMemo(() => {
    if (selectedDrop) return legalDropsForPiece(state, selectedDrop);
    if (selectedSquare) return legalMovesForSquare(state, selectedSquare);
    return [];
  }, [selectedDrop, selectedSquare, state]);

  const moveRestriction = useMemo(() => view === "play" && selectedSquare ? explainMoveRestriction(state, selectedSquare) : undefined, [view, selectedSquare, state]);

  const lastRecord = state.history[state.history.length - 1];
  const lastMove = lastRecord?.move;
  const bottomColor = playMode === "cpu" ? humanColor : "black";
  const topColor = otherTurn(bottomColor);
  const describeSetup = ({ mode, color, difficulty, handicap }: typeof gameSetup) =>
    mode === "human" ? "人対人" : [
      "CPU",
      cpuDifficulties.find(item => item.id === difficulty)?.label,
      handicapOptions.find(([id]) => id === handicap)?.[1],
      handicap === "none" ? `あなたは${colorLabels[color]}` : "あなたは下手"
    ].join("・");
  const lightweightScore = useMemo(() => materialScore(state), [state]);
  const positionHint = useMemo(() => makePositionHint(state), [state]);
  const isCpuTurn =
    playMode === "cpu" && state.turn !== humanColor && !state.result;

  useEffect(() => {
    if (playMode !== "cpu" || !state.result || openedReviewFor.current === state) return;
    openedReviewFor.current = state;
    if (view === "play") setView("review");
  }, [view, playMode, state]);

  useEffect(() => {
    if (!isCpuTurn || state.result || cpuInFlightRef.current) return;

    const requestSeq = cpuRequestSeqRef.current + 1;
    cpuRequestSeqRef.current = requestSeq;
    cpuInFlightRef.current = true;
    const requestMoveNumber = state.moveNumber;
    const requestTurn = state.turn;
    setCpuThinking(true);
    setNotice("CPUが考えています。");
    const request = async () => {
      if (cpuDifficulty === "intro") {
        return {
          move: chooseFallbackMove(state, engineSettings),
          message: "練習 CPU が指しました。"
        };
      }
      const result = await requestBestMove(state, {
        ...engineSettings,
        multiPV: cpuDifficulty === "easy" ? 3 : 1
      }, { extendedSearch: cpuDifficulty === "strong" });
      if (result.bestmove === "resign") return { message: result.message };
      const easyMove = cpuDifficulty === "easy" && result.source === "usi"
        ? findEasyEngineMove(state, result)
        : undefined;
      return {
        move: easyMove ?? bestMoveResultToMove(state, result),
        message: easyMove ? "やねうら王が稽古向けの候補手を指しました。" : result.message
      };
    };
    request()
      .then((result) => {
        if (cpuRequestSeqRef.current !== requestSeq) return;
        if (!result.move) {
          setState((current) => ({
            ...current,
            result: `${colorLabels[humanColor]}の勝ち`
          }));
          recordGameResult(`${colorLabels[humanColor]}の勝ち`, state.history.length);
          return;
        }
        const move = result.move;
        setState((current) => {
          if (
            cpuRequestSeqRef.current !== requestSeq ||
            current.moveNumber !== requestMoveNumber ||
            current.turn !== requestTurn ||
            current.result
          ) {
            return current;
          }
          const next = applyMove(current, move);
          if (next.result) recordGameResult(next.result, next.history.length);
          return next;
        });
        setNotice(result.message ?? "");
      })
      .catch((error) => {
        setNotice(error instanceof Error ? error.message : String(error));
      })
      .finally(() => {
        if (cpuRequestSeqRef.current === requestSeq) {
          cpuInFlightRef.current = false;
          setCpuThinking(false);
        }
      });
  }, [cpuDifficulty, engineSettings, humanColor, isCpuTurn, state]);

  useEffect(()=>{
    const history=state.history;
    if(playMode==="cpu"&&history.length>=2) {
      const own=history[history.length-2],reply=history[history.length-1];
      if(own.color===humanColor&&reply.captured&&own.move.to.x===reply.move.to.x&&own.move.to.y===reply.move.to.y) {
        void import("./domain/dojo").then(m=>m.capturePersonalReview(state,humanColor)).catch(()=>{}); // Never block normal play.
      }
    }
  },[state,playMode,humanColor]);

  const openGameSetup = () => {
    setGameSetup({ mode: playMode, color: humanColor, difficulty: cpuDifficulty, handicap: engineSettings.handicap });
    setupDialog.current?.showModal();
  };

  const startNewGame = () => {
    const { mode, color, difficulty, handicap: configuredHandicap } = gameSetup;
    const settings = { ...engineSettings, handicap: configuredHandicap };
    saveLocalEngineSettings(settings);
    setEngineSettings(settings);
    setCpuDifficulty(difficulty);
    cpuRequestSeqRef.current += 1;
    cpuInFlightRef.current = false;
    setCpuThinking(false);
    const handicap = mode === "cpu" ? configuredHandicap : "none";
    setActiveHandicap(handicap);
    const player = handicap === "none" ? color : "black";
    setState(startHandicapGame(handicap, player));
    setPlayMode(mode);
    setHumanColor(player);
    setSelectedSquare(null);
    setSelectedDrop(null);
    setPendingPromotion(null);
    setNotice("");
    setView("play");
  };

  const lastObservedGame = useRef(state);
  useEffect(() => {
    const previous = lastObservedGame.current;
    lastObservedGame.current = state;
    if ((view === "play" || view === "review") && !previous.result && state.result &&
        state.history.length === previous.history.length + 1 &&
        isInCheck(state, state.turn) && generateLegalMoves(state).length === 0) {
      playMateEffect();
    }
  }, [state, view, playMateEffect]);

  const commitMove = (move: Move) => {
    try {
      const next = applyMove(state, move);
      setState(next);
      setSelectedSquare(null);
      setSelectedDrop(null);
      setPendingPromotion(null);
      setNotice("");
      if (next.result) {
        recordGameResult(next.result, next.history.length);
        setView("review");
      }
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "その手は指せません。");
    }
  };

  const handleSquareClick = (square: Square) => {
    if (cpuThinking || state.result) return;
    if (playMode === "cpu" && state.turn !== humanColor) return;

    if (selectedDrop) {
      const drops = legalDropsForPiece(state, selectedDrop).filter(
        (move) => move.to.x === square.x && move.to.y === square.y
      );
      if (drops.length > 0) commitMove(drops[0]);
      return;
    }

    const clickedPiece = getPiece(state.board, square);
    if (!selectedSquare) {
      if (clickedPiece?.color === state.turn) {
        setSelectedSquare(square);
        setNotice("");
      }
      return;
    }

    if (
      clickedPiece &&
      clickedPiece.color === state.turn &&
      clickedPiece !== getPiece(state.board, selectedSquare)
    ) {
      setSelectedSquare(square);
      return;
    }

    const candidates = legalMovesForSquare(state, selectedSquare).filter(
      (move) => move.to.x === square.x && move.to.y === square.y
    );
    if (candidates.length === 0) {
      // Keep the explanation visible when a king-safety-restricted move is attempted.
      if (!moveRestriction || (selectedSquare.x === square.x && selectedSquare.y === square.y)) setSelectedSquare(null);
      return;
    }

    if (candidates.length > 1) {
      const piece = getPiece(state.board, selectedSquare);
      setPendingPromotion({
        moves: candidates,
        piece: piece ? pieceText(piece) : "駒"
      });
      return;
    }

    commitMove(candidates[0]);
  };

  const handleSelectDrop = (kind: PieceKind) => {
    setSelectedSquare(null);
    setSelectedDrop((current) => (current === kind ? null : kind));
  };

  const handleUndo = () => {
    if (cpuThinking || state.history.length === 0) return;
    const count =
      playMode === "cpu" && state.turn === humanColor && state.history.length >= 2
        ? 2
        : 1;
    setState(undoLastMove(state, count));
    setSelectedSquare(null);
    setSelectedDrop(null);
    setNotice("待ったしました。");
  };

  const resign = () => {
    setState((current) => {
      const next = {
        ...current,
        result: `${colorLabels[otherTurn(current.turn)]}の勝ち（投了）`
      };
      recordGameResult(next.result, next.history.length);
      return next;
    });
    setView("review");
  };

  const openGameImport = () => {
    gameFileInputRef.current?.click();
  };

  const handleImportGameJson = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    try {
      const loaded = importGameFileContent(await file.text(), file.name);
      cpuRequestSeqRef.current += 1;
      cpuInFlightRef.current = false;
      setCpuThinking(false);
      setState(loaded);
      setPlayMode("human");
      setHumanColor(loaded.turn);
      setSelectedSquare(null);
      setSelectedDrop(null);
      setPendingPromotion(null);
      setNotice("棋譜を読み込みました。");
      setView("analysis");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "棋譜を読み込めませんでした。");
      setView("play");
    }
  };

  const startFromSfen = () => {
    if (!sfenText.trim()) {
      setNotice("SFENを入力してください。");
      return;
    }
    try {
      const loaded = importSfen(sfenText);
      cpuRequestSeqRef.current += 1;
      cpuInFlightRef.current = false;
      setCpuThinking(false);
      setState(loaded);
      setPlayMode("human");
      setHumanColor(loaded.turn);
      setSelectedSquare(null);
      setSelectedDrop(null);
      setPendingPromotion(null);
      setNotice("SFEN局面から開始しました。");
      setView("play");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "SFENを読み込めませんでした。");
    }
  };

  const updateMoveComment = (ply: number, comment: string) => {
    if (ply <= 0) return;
    setState((current) => {
      const index = ply - 1;
      if (!current.history[index]) return current;
      const history = current.history.map((record, recordIndex) =>
        recordIndex === index ? { ...record, comment } : record
      );
      return { ...current, history };
    });
  };

  return (
    <div className="appShell">
      {unsaved && <p role="alert" className="panel">一部の進捗を保存できません。この画面で続けられますが、再読み込みや終了で失われます。 <button onClick={retryUnsavedProgress}>保存を再試行</button></p>}
      <input
        ref={gameFileInputRef}
        className="fileInput"
        type="file"
        accept="application/json,.json,.sfen,.kif,.csa,.txt"
        aria-label="棋譜JSON読み込み"
        onChange={handleImportGameJson}
      />
      <header className="topbar">
        <div className="brand">
          <img src={assets.fuPontaPortrait} alt="" />
          <div>
            <span>将棋ストーリー道場</span>
            <strong>定跡から実戦へ</strong>
          </div>
        </div>
        <nav className="tabs desktopTabs" aria-label="画面切り替え">
          <button className={view === "hasami" ? "active" : ""} onClick={openHasami}>はさみ将棋</button>
          <button className={view === "dojo" ? "active" : ""} onClick={() => setView("dojo")}>学習道場</button>
          <button className={view === "dojo-review" ? "active" : ""} onClick={() => setView("dojo-review")}>復習ノート</button>
          <button className={view === "play" ? "active" : ""} onClick={() => setView("play")}>
            対局
          </button>
          <button className={view === "story" ? "active" : ""} onClick={() => setView("story")}>
            ストーリー
          </button>
          <button className={view === "lesson" ? "active" : ""} onClick={() => setView("lesson")}>
            レッスン
          </button>
          <button className={view === "tsume" ? "active" : ""} onClick={() => setView("tsume")}>
            詰将棋
          </button>
          <button className={view === "review" ? "active" : ""} onClick={() => setView("review")}>
            レビュー
          </button>
          <button className={view === "analysis" ? "active" : ""} onClick={() => setView("analysis")}>
            検討
          </button>
          <button className={view === "assets" ? "active" : ""} onClick={() => setView("assets")}>
            アセット
          </button>
          <button className={view === "settings" ? "active" : ""} onClick={() => setView("settings")}>
            設定
          </button>
        </nav>
      </header>
      <nav className="mobileNav" aria-label="スマホ用画面切り替え">
        <button className={view==="play"?"active":""} onClick={()=>{setView("play");setMobileMore(false);}}>対局</button>
        <button className={view==="dojo"?"active":""} onClick={()=>{setView("dojo");setMobileMore(false);}}>学習道場</button>
        <button className={view==="dojo-review"?"active":""} onClick={()=>{setView("dojo-review");setMobileMore(false);}}>復習</button>
        <button className={view==="tsume"?"active":""} onClick={()=>{setView("tsume");setMobileMore(false);}}>詰将棋</button>
        <button className={view==="hasami"?"active":""} aria-expanded={mobileMore} onClick={()=>setMobileMore(v=>!v)}>その他</button>
      </nav>
      {mobileMore&&<div className="mobileMore" role="group" aria-label="その他の機能">
        {([["hasami","はさみ将棋"],["story","従来のストーリー"],["lesson","解説教材"],["review","対局レビュー"],["analysis","検討"],["settings","設定"],["assets","アセット"]] as [View,string][]).map(([id,label])=><button key={id} onClick={()=>{if(id==="hasami")openHasami();else{setView(id);setMobileMore(false);}}}>{label}</button>)}
      </div>}
      {view==="hasami"&&<Suspense fallback={<p role="status">読み込み中…</p>}><HasamiPanel onBack={()=>{setView(hasamiBack);window.scrollTo(0,0);}}/></Suspense>}
      {(view==="dojo"||view==="dojo-review")&&<main className="dojoMain"><Suspense fallback={<p role="status">学習道場を読み込み中…</p>}><DojoPanel key={view} reviewOnly={view==="dojo-review"} engineSettings={engineSettings} onLegacyLesson={()=>setView("lesson")} onOpenStory={()=>setView("story")} onHasami={openHasami} openBogin={boginFromStory} onReturnToStory={boginFromStory?()=>{setBoginFromStory(false);setView("story");}:undefined}/></Suspense></main>}

      {view === "play" && (
        <main className="playLayout">
          <section className="leftRail">
            <div className="characterPanel">
              <img src={assets.fuPontaHappy} alt={`${guide.name} 立ち絵`} />
              <div>
                <strong>{guide.name}</strong>
                <p>{dialogue}</p>
              </div>
            </div>
            <div className="panel">
              <div className="panelTitle">棋譜・局面</div>
              <div className="toolbar vertical">
                <button onClick={() => downloadGameFile(state, "json")} disabled={!state.history.length}>
                  JSON保存
                </button>
                <button onClick={() => downloadGameFile(state, "sfen")} disabled={!state.history.length}>
                  SFEN保存
                </button>
                <button onClick={() => downloadGameFile(state, "kif")} disabled={!state.history.length}>
                  KIF保存
                </button>
                <button onClick={() => downloadGameFile(state, "csa")} disabled={!state.history.length}>
                  CSA保存
                </button>
                <button onClick={openGameImport}>棋譜読込</button>
              </div>
              <div className="sfenStartBox">
                <label>
                  SFEN局面開始
                  <textarea
                    rows={3}
                    value={sfenText}
                    onChange={(event) => setSfenText(event.target.value)}
                    placeholder="sfen lnsgkgsnl/1r5b1/... b - 1"
                  />
                </label>
                <button className="ghostAction" onClick={startFromSfen}>
                  SFEN開始
                </button>
              </div>
            </div>
            <MoveList state={state} />
          </section>

          <section className="boardColumn">
            <div className="gameHeader">
              <h1>通常対局</h1>
              <button className="newGameAction" onClick={openGameSetup}>新しい対局</button>
            </div>
            <p className="gameConditions">{describeSetup({
              mode: playMode, color: humanColor, difficulty: cpuDifficulty, handicap: activeHandicap
            })}</p>
            {moveRestriction && <p className="kingSafetyNotice" role="status">{moveRestriction.message}</p>}
            <PieceStand
              state={state}
              color={topColor}
              active={!state.result && state.turn === topColor && playMode === "human"}
              selectedDrop={state.turn === topColor ? selectedDrop : null}
              onSelectDrop={handleSelectDrop}
              label={playMode === "cpu" ? `相手（${colorLabels[topColor]}）` : colorLabels[topColor]}
              turnLabel={playMode === "cpu" ? (cpuThinking ? "CPU思考中" : "相手の番") : undefined}
              compact
            />
            <Board
              state={state}
              selectedSquare={selectedSquare}
              legalTargets={legalTargets}
              kingSafetySquares={moveRestriction?.focus}
              lastMove={lastMove}
              onSquareClick={handleSquareClick}
              flipped={bottomColor === "white"}
            />
            <PieceStand
              state={state}
              color={bottomColor}
              active={!state.result && state.turn === bottomColor}
              selectedDrop={state.turn === bottomColor ? selectedDrop : null}
              onSelectDrop={handleSelectDrop}
              label={playMode === "cpu" ? `あなた（${colorLabels[bottomColor]}）` : colorLabels[bottomColor]}
              turnLabel={playMode === "cpu" ? "あなたの番" : undefined}
              compact
            />
            <div className="gameMoveStatus">
              <span>直前の一手</span>
              <strong>{lastRecord?.label ?? "まだ指していません"}</strong>
            </div>
            <div className="gameActions">
              <button onClick={handleUndo} disabled={cpuThinking || !state.history.length}>待った</button>
              {playMode === "cpu" && (
                <button aria-pressed={coachEnabled} onClick={() => setCoachEnabled(!coachEnabled)}>ヒント</button>
              )}
              <details className="gameActionsMenu">
                <summary>対局操作</summary>
                <button onClick={() => resignDialog.current?.showModal()} disabled={cpuThinking || Boolean(state.result)}>投了</button>
              </details>
            </div>
            {state.result && <button onClick={() => setView("review")}>感想戦へ戻る</button>}
            {notice && <p className="gameConditions" role="status">{notice}</p>}
            {playMode === "cpu" && nextGameFocus && !state.result && (
              <p className="engineStatus"><strong>今回の目標</strong>　{nextGameFocus}</p>
            )}
            {browserRuntime && playMode === "cpu" && cpuDifficulty !== "intro" && (
              <p className="engineStatus" role="status" aria-live="polite"
                data-engine-phase={browserEngine.phase}
                data-engine-metrics={browserEngine.metrics ? JSON.stringify(browserEngine.metrics) : undefined}>
                {browserEngine.phase === "ready" ? "やねうら王 Wasm：準備完了"
                  : browserEngine.phase === "failed" ? "やねうら王 Wasm：利用できません。練習CPUで対局できます。"
                  : browserEngine.phase === "initializing" ? "やねうら王 Wasm：評価データを初期化中"
                  : "やねうら王 Wasm：エンジン・評価データを読み込み中"}
                {browserEngine.phase === "failed" && (
                  <> <button onClick={() => void startBrowserEngine(true).catch(() => {})}>再試行</button></>
                )}
              </p>
            )}
            {coachEnabled && playMode === "cpu" && state.turn === humanColor && !state.result && (
              <Suspense fallback={null}>
                <PlayCoach key={toSfen(state)} position={state} settings={engineSettings} prompt={positionHint} />
              </Suspense>
            )}
            <button className="dojoEntry" onClick={() => setView("dojo")}>定跡を学ぶ・学習道場へ</button>
            <button className="dojoBtn" onClick={openHasami}>こども向け・はさみ将棋で遊ぶ</button>
          </section>

          <dialog className="gameDialog" ref={setupDialog} aria-labelledby="new-game-title">
            <form onSubmit={(event) => {
              event.preventDefault();
              startNewGame();
              setupDialog.current?.close();
            }}>
              <h2 id="new-game-title">新しい対局</h2>
              <label>対局相手
                <select value={gameSetup.mode} onChange={(event) => setGameSetup({ ...gameSetup, mode: event.target.value as PlayMode })}>
                  <option value="cpu">CPU</option>
                  <option value="human">人対人</option>
                </select>
              </label>
              {gameSetup.mode === "cpu" && (
                <>
                  <fieldset className="cpuDifficulty">
                    <legend>CPUの難易度</legend>
                    <div className="cpuDifficultyOptions">
                      {cpuDifficulties.map(({ id, label }) => (
                        <label key={id}>
                          <input type="radio" name="cpu-difficulty" value={id}
                            checked={gameSetup.difficulty === id}
                            onChange={() => setGameSetup({ ...gameSetup, difficulty: id })} />
                          <span>{label}</span>
                        </label>
                      ))}
                    </div>
                    <p>{cpuDifficulties.find(({ id }) => id === gameSetup.difficulty)?.description}</p>
                  </fieldset>
                  <label>手合割
                    <select value={gameSetup.handicap} onChange={(event) => setGameSetup({
                      ...gameSetup, handicap: event.target.value as EngineSettings["handicap"]
                    })}>
                      {handicapOptions.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                    </select>
                  </label>
                  {gameSetup.handicap === "none" ? (
                    <label>あなたの手番
                      <select value={gameSetup.color} onChange={(event) => setGameSetup({ ...gameSetup, color: event.target.value as Color })}>
                        <option value="black">先手</option>
                        <option value="white">後手</option>
                      </select>
                    </label>
                  ) : <p>上手のCPUが先に指します。</p>}
                </>
              )}
              <p className="gameConditions">{describeSetup(gameSetup)}</p>
              {state.history.length > 0 && !state.result && <p>開始すると、いまの対局は終了します。</p>}
              <div className="gameDialogActions">
                <button type="button" onClick={() => setupDialog.current?.close()}>戻る</button>
                <button className="newGameAction" type="submit">対局開始</button>
              </div>
            </form>
          </dialog>
          <dialog className="gameDialog" ref={resignDialog} aria-labelledby="resign-title">
            <h2 id="resign-title">投了しますか？</h2>
            <div className="gameDialogActions">
              <button autoFocus onClick={() => resignDialog.current?.close()}>対局に戻る</button>
              <button onClick={() => { resignDialog.current?.close(); resign(); }}>投了する</button>
            </div>
          </dialog>
          <aside className="rightRail">
            <div className="statusPanel">
              <span>手番</span>
              <strong>{colorLabels[state.turn]}</strong>
              {cpuThinking && <p>{browserRuntime && (browserEngine.phase === "loading" || browserEngine.phase === "initializing" || browserEngine.phase === "idle") ? "CPU準備中（読み込み完了後に応手します）" : "CPU思考中"}</p>}
              {state.result && <p>{state.result}</p>}
              {engineSettings.showEvalDuringGame && engineSettings.lightweightEval && (
                <p>
                  形勢: {lightweightScore === 0 ? "互角" : lightweightScore > 0 ? `先手 +${lightweightScore}` : `後手 +${Math.abs(lightweightScore)}`}
                </p>
              )}
              {engineSettings.showHintsDuringGame && !(coachEnabled && playMode === "cpu") && <p>{positionHint}</p>}
            </div>
            <ReviewPanel state={state} engineSettings={engineSettings} />
          </aside>
        </main>
      )}

      {view === "lesson" && (
        <main className="singleLayout">
          {returnToStory && <button className="dojoBtn" onClick={() => { setReturnToStory(false); setView("story"); }}>物語に戻る</button>}
          <LessonPanel requestedLessonId={requestedLessonId} />
        </main>
      )}

      {view === "story" && (
        <main className="singleLayout wideSingle">
          <StoryPanel
            onStartBogin={()=>{setBoginFromStory(true);setView("dojo");}}
            onStartLesson={(lessonId) => {
              setReturnToStory(true);
              setRequestedLessonId(lessonId);
              setView("lesson");
            }}
            onStartTsume={() => { setReturnToStory(true); setView("tsume"); }}
          />
        </main>
      )}

      {view === "tsume" && (
        <main className="singleLayout wideSingle">
          {returnToStory && <button className="dojoBtn" onClick={() => { setReturnToStory(false); setView("story"); }}>物語に戻る</button>}
          <TsumePanel />
        </main>
      )}

      {view === "review" && (
        <main className={`singleLayout${mateEffect ? " mateCelebration" : ""}`}>
          {mateEffect && <span className="moveCelebrationLabel" role="status">詰み</span>}
          {playMode === "cpu" && state.result && (
            <Suspense fallback={<p role="status">感想戦を準備中…</p>}>
              <EngineCoachReview key={toSfen(state)} state={state} player={humanColor}
                settings={engineSettings} onFocus={setNextGameFocus} onClose={() => setView("play")} />
            </Suspense>
          )}
          {playMode === "cpu" && state.result ? (
            <details className="reviewDetails">
              <summary>詳細な解析・形勢グラフ</summary>
              <ReviewPanel state={state} engineSettings={engineSettings} />
            </details>
          ) : <ReviewPanel state={state} engineSettings={engineSettings} />}
        </main>
      )}

      {view === "analysis" && (
        <main className="singleLayout wideSingle">
          <AnalysisPanel
            state={state}
            onImportGame={openGameImport}
            engineSettings={engineSettings}
            onUpdateMoveComment={updateMoveComment}
          />
        </main>
      )}

      {view === "settings" && (
        <main className="singleLayout">
          <label className="panel moveEffectsSetting">
            <input type="checkbox" checked={effectsEnabled} onChange={event => {
              const enabled = event.target.checked;
              setEffectsEnabled(enabled);
              saveMoveEffects(enabled);
            }} />
            対局・稽古の演出
          </label>
          <SettingsPanel
            settings={engineSettings}
            onSettingsChange={setEngineSettings}
          />
        </main>
      )}

      {view === "assets" && (
        <main className="singleLayout wideSingle">
          <AssetPanel />
        </main>
      )}

      {pendingPromotion && (
        <PromotionDialog
          moves={pendingPromotion.moves}
          turnLabel={state.turn}
          piece={pendingPromotion.piece}
          onChoose={commitMove}
          onCancel={() => setPendingPromotion(null)}
        />
      )}
    </div>
  );
}

function otherTurn(color: Color): Color {
  return color === "black" ? "white" : "black";
}

function makePositionHint(state: GameState): string {
  if (isInCheck(state, state.turn)) {
    return "ヒント: 王手されています。まず王様の逃げ道、合駒、取る手を順に見ましょう。";
  }
  const legalMoves = generateLegalMoves(state);
  const capture = legalMoves.find((move) => state.board[move.to.y][move.to.x]);
  if (capture) {
    return `ヒント: 取れる駒があります。${capture.drop ? "持ち駒" : "盤上の駒"}の働きを確認しましょう。`;
  }
  const promote = legalMoves.find((move) => move.promote);
  if (promote) {
    return "ヒント: 成れる手があります。成ると駒の働きが強くなります。";
  }
  return "ヒント: 王様の安全、取られそうな駒、攻めに参加できる駒の順に見ましょう。";
}
