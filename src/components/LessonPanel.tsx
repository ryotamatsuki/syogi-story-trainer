import { useEffect, useMemo, useState } from "react";
import { Board } from "./Board";
import characters from "../data/characters.json";
import lessons from "../data/lessons.json";
import { assets, AssetKey } from "../data/assets";
import {
  GameState,
  Move,
  applyMove,
  describeMove,
  initialState,
  parseUsiMove
} from "../domain/shogi";
import { progressKeys, readJson, writeJson } from "../domain/progress";

const PROGRESS_KEY = progressKeys.lesson;

interface LessonProgress {
  completed: Record<string, boolean>;
  attempts?: Record<string, number>;
  mistakes?: Record<string, number>;
}

interface LessonPanelProps {
  requestedLessonId?: string;
}

export function LessonPanel({ requestedLessonId }: LessonPanelProps) {
  const [lessonIndex, setLessonIndex] = useState(0);
  const [stepIndex, setStepIndex] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [feedback, setFeedback] = useState("");
  const [progress, setProgress] = useState<LessonProgress>(() => {
    return readJson<LessonProgress>(PROGRESS_KEY, { completed: {} });
  });
  const [repeatOnly, setRepeatOnly] = useState(false);

  const lesson = lessons[lessonIndex];
  const teacher = characters.find((character) => character.id === lesson.teacherId);
  const step = lesson.steps[stepIndex];
  const complete = Boolean(progress.completed[lesson.id]);
  const teacherAsset = teacher?.assets.portrait as AssetKey | undefined;
  const background = assets[lesson.backgroundId as AssetKey];
  const answeredCorrectly = selected === step.answer;
  const visibleLessons = repeatOnly
    ? lessons.filter((item) => !progress.completed[item.id])
    : lessons;
  const activeLessonIndex = visibleLessons.findIndex((item) => item.id === lesson.id);

  const lessonPosition = useMemo(
    () => buildLessonPosition(lesson.steps, stepIndex),
    [lesson.steps, stepIndex]
  );
  const selectedMove = useMemo(
    () => (selected ? parseLessonMove(selected) : null),
    [selected]
  );
  const previousMove = useMemo(
    () => previousLessonMove(lesson.steps, stepIndex),
    [lesson.steps, stepIndex]
  );

  const correctCount = useMemo(
    () => (complete ? lesson.steps.length : Math.max(0, stepIndex)),
    [complete, lesson.steps.length, stepIndex]
  );

  const choose = (option: string) => {
    setSelected(option);
    if (option === step.answer) {
      const isLast = stepIndex >= lesson.steps.length - 1;
      const opponentText = "opponentExplain" in step ? ` ${step.opponentExplain}` : "";
      setFeedback(`${step.explain}${opponentText}`);
      if (isLast) {
        const next = {
          ...progress,
          completed: { ...progress.completed, [lesson.id]: true },
          attempts: {
            ...(progress.attempts ?? {}),
            [lesson.id]: ((progress.attempts ?? {})[lesson.id] ?? 0) + 1
          }
        };
        setProgress(next);
        writeJson(PROGRESS_KEY, next);
      }
    } else {
      const next = {
        ...progress,
        mistakes: {
          ...(progress.mistakes ?? {}),
          [lesson.id]: ((progress.mistakes ?? {})[lesson.id] ?? 0) + 1
        }
      };
      setProgress(next);
      writeJson(PROGRESS_KEY, next);
      setFeedback(
        "惜しいです。選び直せます。飛車、歩、銀が同じ方面で働く手を探してみましょう。"
      );
    }
  };

  const nextStep = () => {
    setSelected(null);
    setFeedback("");
    setStepIndex((current) => Math.min(current + 1, lesson.steps.length - 1));
  };

  const resetLesson = () => {
    setStepIndex(0);
    setSelected(null);
    setFeedback("");
    const next = { completed: { ...progress.completed, [lesson.id]: false } };
    setProgress(next);
    writeJson(PROGRESS_KEY, next);
  };

  const selectLesson = (index: number) => {
    setLessonIndex(index);
    setStepIndex(0);
    setSelected(null);
    setFeedback("");
  };

  useEffect(() => {
    if (!requestedLessonId) return;
    const index = lessons.findIndex((item) => item.id === requestedLessonId);
    if (index < 0) return;
    setRepeatOnly(false);
    selectLesson(index);
  }, [requestedLessonId]);

  return (
    <section className="lessonSurface">
      <div className="lessonHero" style={{ backgroundImage: `url(${background})` }}>
        <div>
          <span className="eyebrow">ストーリーMVP</span>
          <h2>{lesson.title}</h2>
          <p>{teacher?.dialogues.start}</p>
        </div>
        {teacherAsset && (
          <img src={assets[teacherAsset]} alt={`${teacher?.name} 立ち絵`} />
        )}
      </div>

      <div className="lessonSelector" role="tablist" aria-label="教材選択">
        {visibleLessons.map((item, index) => (
          <button
            key={item.id}
            className={item.id === lesson.id ? "active" : ""}
            onClick={() => selectLesson(lessons.findIndex((candidate) => candidate.id === item.id))}
            role="tab"
            aria-selected={item.id === lesson.id}
          >
            {item.title}
          </button>
        ))}
      </div>
      <div className="lessonModeBar">
        <button
          className={repeatOnly ? "active" : ""}
          onClick={() => {
            const next = !repeatOnly;
            setRepeatOnly(next);
            if (next && visibleLessons.length > 0 && activeLessonIndex < 0) {
              const firstIncomplete = lessons.findIndex((item) => !progress.completed[item.id]);
              if (firstIncomplete >= 0) selectLesson(firstIncomplete);
            }
          }}
        >
          反復練習
        </button>
        <span>
          未クリア {lessons.filter((item) => !progress.completed[item.id]).length} / {lessons.length}
        </span>
      </div>

      <div className="lessonBody">
        <div className="lessonCard">
          <div className="lessonProgress">
            <span>
              {correctCount}/{lesson.steps.length}
            </span>
            <progress value={correctCount} max={lesson.steps.length} />
          </div>
          <h3>{step.question}</h3>
          {"opponent" in step && (
            <p className="lessonOpponent">
              応手つき定跡: 正解後に後手の応手まで進めます。
            </p>
          )}
          <div className="optionGrid">
            {step.options.map((option) => {
              const isCorrect = answeredCorrectly && option === step.answer;
              const isWrong = selected === option && option !== step.answer;
              return (
                <button
                  key={option}
                  className={`${isCorrect ? "correct" : ""} ${isWrong ? "wrong" : ""}`}
                  onClick={() => choose(option)}
                  disabled={answeredCorrectly || complete}
                >
                  <span className="optionLabel">
                    {formatLessonMove(lessonPosition, option)}
                  </span>
                </button>
              );
            })}
          </div>
          {feedback && <p className="feedback">{feedback}</p>}
          <div className="toolbar">
            <button onClick={nextStep} disabled={!answeredCorrectly || complete}>
              次へ
            </button>
            <button onClick={resetLesson} className="ghost">
              もう一度
            </button>
          </div>
        </div>

        <div className="lessonSideStack">
          <div className="lessonCard lessonBoardCard">
            <h3>現在の盤面</h3>
            <Board
              state={lessonPosition}
              selectedSquare={selectedMove?.from ?? null}
              legalTargets={selectedMove ? [selectedMove] : []}
              lastMove={previousMove ?? undefined}
              onSquareClick={() => undefined}
            />
            <p className="lessonBoardHint">
              選択肢を押すと、その手の出発地点と行き先が盤面で光ります。
            </p>
          </div>

          <div className="lessonCard badgeCard">
          <img src={assets[lesson.badgeId as AssetKey]} alt="レッスンバッジ" />
          <strong>{complete ? "クリア済み" : "クリア報酬"}</strong>
          <p>教材を最後まで進めると、バッジを獲得できます。</p>
          {"parentNote" in lesson && typeof lesson.parentNote === "string" && (
            <p className="parentNote">{lesson.parentNote}</p>
          )}
          </div>
        </div>
      </div>
    </section>
  );
}

type LessonStep = {
  answer: string;
  opponent?: string;
};

function buildLessonPosition(steps: LessonStep[], stepIndex: number): GameState {
  let position = initialState();
  for (const item of steps.slice(0, stepIndex)) {
    try {
      position = applyMove(position, parseUsiMove(item.answer));
      if (item.opponent) {
        position = applyMove(position, parseUsiMove(item.opponent));
      }
    } catch {
      return position;
    }
  }
  return { ...position, turn: "black" };
}

function previousLessonMove(steps: LessonStep[], stepIndex: number): Move | null {
  if (stepIndex <= 0) return null;
  const previous = steps[stepIndex - 1];
  return parseLessonMove(previous.opponent ?? previous.answer);
}

function formatLessonMove(position: GameState, usi: string): string {
  try {
    return describeMove(position, parseUsiMove(usi));
  } catch {
    return usi;
  }
}

function parseLessonMove(usi: string): Move | null {
  try {
    return parseUsiMove(usi);
  } catch {
    return null;
  }
}
