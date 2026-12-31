import { useEffect, useMemo, useState } from "react";
import { Board } from "./Board";
import { PieceStand } from "./PieceStand";
import puzzles from "../data/tsume-puzzles.json";
import {
  Color,
  Board as ShogiBoard,
  GameState,
  Move,
  MoveRecord,
  PieceKind,
  Square,
  applyMove,
  colorLabels,
  getPiece,
  initialState,
  legalDropsForPiece,
  legalMovesForSquare,
  moveToUsi,
  parseUsiMove,
  replay,
  usiToSquare
} from "../domain/shogi";
import { progressKeys, readJson, writeJson } from "../domain/progress";
import {
  completeTsumeDefenderHand,
  tsumeDepthFromDifficulty,
  validateTsumePosition
} from "../domain/tsume";

const TSUME_PROGRESS_KEY = progressKeys.tsume;

interface PuzzlePiece {
  square: string;
  color: Color;
  kind: PieceKind;
  promoted?: boolean;
}

interface Puzzle {
  id: string;
  title: string;
  theme: string;
  difficulty: string;
  description: string;
  turn?: Color;
  pieces?: PuzzlePiece[];
  hands?: {
    black: Partial<Record<PieceKind, number>>;
    white: Partial<Record<PieceKind, number>>;
  };
  answer: string;
  solution: string[];
  hint: string;
  explain: string;
  historyBefore?: MoveRecord[];
  strictTsume?: boolean;
}

interface TsumeProgress {
  solved: Record<string, boolean>;
}

export function TsumePanel() {
  const [puzzleIndex, setPuzzleIndex] = useState(0);
  const [difficultyFilter, setDifficultyFilter] = useState("すべて");
  const reviewPuzzles = useMemo(
    () => readJson<Puzzle[]>(progressKeys.reviewTsume, []),
    []
  );
  const allPuzzles = useMemo(
    () => [...(puzzles as Puzzle[]), ...reviewPuzzles],
    [reviewPuzzles]
  );
  const difficultyOptions = useMemo(
    () => ["すべて", ...Array.from(new Set(allPuzzles.map((item) => item.difficulty)))],
    [allPuzzles]
  );
  const filteredPuzzles = allPuzzles.filter(
    (item) => difficultyFilter === "すべて" || item.difficulty === difficultyFilter
  ) as Puzzle[];
  const activePuzzles = filteredPuzzles.length > 0 ? filteredPuzzles : allPuzzles;
  const activePuzzleIndex = Math.min(puzzleIndex, activePuzzles.length - 1);
  const puzzle = activePuzzles[activePuzzleIndex];
  const initialPuzzleState = useMemo(() => buildPuzzleState(puzzle), [puzzle]);
  const strictTsume = isStrictTsumePuzzle(puzzle);
  const tsumeDepth = useMemo(
    () => tsumeDepthFromDifficulty(puzzle.difficulty),
    [puzzle.difficulty]
  );
  const validation = useMemo(
    () =>
      strictTsume
        ? validateTsumePosition(initialPuzzleState, puzzle.answer, tsumeDepth)
        : null,
    [initialPuzzleState, puzzle.answer, strictTsume, tsumeDepth]
  );
  const shorterValidation = useMemo(
    () =>
      strictTsume && tsumeDepth > 1
        ? validateTsumePosition(initialPuzzleState, "", tsumeDepth - 2)
        : null,
    [initialPuzzleState, strictTsume, tsumeDepth]
  );
  const exactDepth = !shorterValidation || shorterValidation.winningMoves.length === 0;
  const [position, setPosition] = useState<GameState>(initialPuzzleState);
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [selectedDrop, setSelectedDrop] = useState<PieceKind | null>(null);
  const [feedback, setFeedback] = useState("");
  const [showHint, setShowHint] = useState(false);
  const [replayIndex, setReplayIndex] = useState(0);
  const [progress, setProgress] = useState<TsumeProgress>(() => {
    return readJson<TsumeProgress>(TSUME_PROGRESS_KEY, { solved: {} });
  });

  useEffect(() => {
    setPosition(initialPuzzleState);
    setSelectedSquare(null);
    setSelectedDrop(null);
    setFeedback("");
    setShowHint(false);
    setReplayIndex(0);
  }, [initialPuzzleState]);

  const solvedCount = allPuzzles.filter((item) => progress.solved[item.id]).length;
  const legalTargets = useMemo(() => {
    if (selectedDrop) return legalDropsForPiece(position, selectedDrop);
    if (selectedSquare) return legalMovesForSquare(position, selectedSquare);
    return [];
  }, [position, selectedDrop, selectedSquare]);
  const lastMove = position.history[position.history.length - 1]?.move;

  const commitMove = (move: Move) => {
    const usi = moveToUsi(move);
    if (usi !== puzzle.answer) {
      setFeedback(`もう一度考えてみよう。選んだ手: ${usi}`);
      setSelectedSquare(null);
      setSelectedDrop(null);
      return;
    }
    if (strictTsume && validation && !validation.answerMates) {
      setFeedback("この問題データは詰将棋として検証できません。別の問題を選んでください。");
      setSelectedSquare(null);
      setSelectedDrop(null);
      return;
    }

    const next = applyMove(position, move);
    setPosition(next);
    setFeedback(puzzle.explain);
    const nextProgress = {
      solved: { ...progress.solved, [puzzle.id]: true }
    };
    setProgress(nextProgress);
    writeJson(TSUME_PROGRESS_KEY, nextProgress);
    setSelectedSquare(null);
    setSelectedDrop(null);
    setReplayIndex(0);
  };

  const handleSquareClick = (square: Square) => {
    if (progress.solved[puzzle.id]) return;

    if (selectedDrop) {
      const drops = legalDropsForPiece(position, selectedDrop).filter(
        (move) => move.to.x === square.x && move.to.y === square.y
      );
      if (drops.length > 0) commitMove(drops[0]);
      return;
    }

    const clickedPiece = getPiece(position.board, square);
    if (!selectedSquare) {
      if (clickedPiece?.color === position.turn) {
        setSelectedSquare(square);
        setFeedback("");
      }
      return;
    }

    if (
      clickedPiece &&
      clickedPiece.color === position.turn &&
      clickedPiece !== getPiece(position.board, selectedSquare)
    ) {
      setSelectedSquare(square);
      return;
    }

    const candidates = legalMovesForSquare(position, selectedSquare).filter(
      (move) => move.to.x === square.x && move.to.y === square.y
    );
    if (candidates.length === 0) {
      setSelectedSquare(null);
      return;
    }
    const answer = candidates.find((move) => moveToUsi(move) === puzzle.answer);
    commitMove(answer ?? candidates[0]);
  };

  const handleSelectDrop = (kind: PieceKind) => {
    if (progress.solved[puzzle.id]) return;
    setSelectedSquare(null);
    setSelectedDrop((current) => (current === kind ? null : kind));
  };

  const resetPuzzle = () => {
    setPosition(initialPuzzleState);
    setSelectedSquare(null);
    setSelectedDrop(null);
    setFeedback("");
    setShowHint(false);
  };

  const nextPuzzle = () => {
    setPuzzleIndex((current) => (current + 1) % activePuzzles.length);
  };

  const replaySolutionStep = () => {
    const solution = puzzle.solution ?? [puzzle.answer];
    if (!progress.solved[puzzle.id] && replayIndex === 0) {
      setFeedback("正解してから詰み手順を再生できます。");
      return;
    }
    const nextIndex = replayIndex >= solution.length ? 0 : replayIndex + 1;
    let cursor = initialPuzzleState;
    for (const usi of solution.slice(0, nextIndex)) {
      try {
        cursor = applyMove(cursor, parseUsiMove(usi));
      } catch {
        break;
      }
    }
    setPosition(cursor);
    setReplayIndex(nextIndex);
  };

  return (
    <section className="tsumeLayout">
      <aside className="panel tsumeSide">
        <div className="panelTitle">詰将棋道場</div>
        <p className="muted">
          {solvedCount}/{allPuzzles.length} 問クリア
        </p>
        <div className="segmented tsumeFilters">
          {difficultyOptions.map((item) => (
            <button
              className={difficultyFilter === item ? "active" : ""}
              key={item}
              onClick={() => {
                setDifficultyFilter(item);
                setPuzzleIndex(0);
              }}
            >
              {item}
            </button>
          ))}
        </div>
        <div className="tsumePuzzleList">
          {activePuzzles.map((item, index) => (
            <button
              key={item.id}
              className={index === activePuzzleIndex ? "active" : ""}
              onClick={() => setPuzzleIndex(index)}
            >
              <span>{progress.solved[item.id] ? "済" : "問"}</span>
              <strong>{item.title}</strong>
            </button>
          ))}
        </div>
      </aside>

      <section className="tsumeBoardColumn">
        <PieceStand
          state={position}
          color="white"
          active={false}
          selectedDrop={null}
          onSelectDrop={() => undefined}
        />
        <Board
          state={position}
          selectedSquare={selectedSquare}
          legalTargets={legalTargets}
          lastMove={lastMove}
          onSquareClick={handleSquareClick}
        />
        <PieceStand
          state={position}
          color="black"
          active={!progress.solved[puzzle.id]}
          selectedDrop={selectedDrop}
          onSelectDrop={handleSelectDrop}
        />
      </section>

      <aside className="panel tsumeInfo">
        <span className="eyebrow">{puzzle.difficulty} / {puzzle.theme}</span>
        <h2>{puzzle.title}</h2>
        <p>{puzzle.description}</p>
        <div className="tsumeStatus">
          <span>手番</span>
          <strong>{colorLabels[position.turn]}</strong>
          <span>答え</span>
          <strong>{progress.solved[puzzle.id] ? puzzle.answer : "?"}</strong>
          <span>手順</span>
          <strong>
            {replayIndex}/{(puzzle.solution ?? [puzzle.answer]).length}
          </strong>
        </div>
        {strictTsume && validation && (
          <p className={`tsumeValidation ${validation.uniqueFirstMove ? "valid" : "invalid"}`}>
            {validation.uniqueFirstMove
              ? `検証済み: ${exactDepth ? `${tsumeDepth}手詰` : `${tsumeDepth}手以内の詰み`}、初手は一意です。`
              : `要確認: 詰み筋 ${validation.winningMoves.length}件 (${validation.winningMoves.join(", ") || "なし"})`}
          </p>
        )}
        {!strictTsume && (
          <p className="tsumeValidation valid">
            手順検証済み: 収録手順は合法で、最終手で詰みます。
          </p>
        )}
        {showHint && <p className="feedback">{puzzle.hint}</p>}
        {feedback && <p className="feedback">{feedback}</p>}
        <div className="toolbar vertical">
          <button onClick={() => setShowHint(true)}>ヒント</button>
          <button onClick={resetPuzzle}>やり直し</button>
          <button onClick={replaySolutionStep}>詰み手順再生</button>
          <button onClick={nextPuzzle}>次の問題</button>
        </div>
      </aside>
    </section>
  );
}

function buildPuzzleState(puzzle: Puzzle): GameState {
  if (puzzle.historyBefore?.length) {
    return replay(puzzle.historyBefore);
  }

  const state = initialState();
  const board: ShogiBoard = state.board.map((row) => row.map(() => null));
  for (const piece of puzzle.pieces ?? []) {
    const square = usiToSquare(piece.square);
    board[square.y][square.x] = {
      color: piece.color,
      kind: piece.kind,
      promoted: piece.promoted
    };
  }

  const stateWithPieces: GameState = {
    board,
    hands: {
      black: { ...(puzzle.hands?.black ?? {}) },
      white: { ...(puzzle.hands?.white ?? {}) }
    },
    turn: puzzle.turn ?? "black",
    moveNumber: 1,
    history: []
  };
  return isStrictTsumePuzzle(puzzle)
    ? completeTsumeDefenderHand(
        stateWithPieces,
        stateWithPieces.turn === "black" ? "white" : "black"
      )
    : stateWithPieces;
}

export function tsumeAnswerToMove(usi: string): Move | null {
  try {
    return parseUsiMove(usi);
  } catch {
    return null;
  }
}

function isStrictTsumePuzzle(puzzle: Puzzle): boolean {
  return puzzle.strictTsume !== false && puzzle.difficulty !== "実戦復習";
}
