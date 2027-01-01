import { useEffect, useMemo, useState } from "react";
import chapters from "../data/story-chapters.json";
import characters from "../data/characters.json";
import lessons from "../data/lessons.json";
import { assets, AssetKey } from "../data/assets";
import { PROGRESS_EVENT, progressKeys, readJson, writeJson } from "../domain/progress";
import { chapterKey, chapterResults, restoreChapter } from "../domain/boginChapter";

interface StoryProgress {
  activeChapterId?: string;
  completed: Record<string, boolean>;
  badges: Record<string, boolean>;
  affinity?: Record<string, number>;
  titles?: Record<string, boolean>;
  lastBadgeId?: string;
}

interface StoryRequirement {
  lessons?: string[];
  tsumeSolved?: number;
  games?: number;
}

interface StoryChapter {
  id: string;
  order: number;
  title: string;
  subtitle: string;
  summary: string;
  teacherId: string;
  lessonId: string;
  badgeId: AssetKey;
  backgroundId: AssetKey;
  eventImageId?: AssetKey;
  unlockAfter: string | null;
  requirements?: StoryRequirement;
  titleReward?: string;
  eventText?: string;
}

interface StoryPanelProps {
  onStartLesson?: (lessonId: string) => void;
  onStartTsume?: () => void;
  onStartBogin?: () => void;
}

const lessonTitleById = new Map(
  (lessons as Array<{ id: string; title: string }>).map((lesson) => [
    lesson.id,
    lesson.title
  ])
);

export function StoryPanel({ onStartLesson, onStartTsume, onStartBogin }: StoryPanelProps) {
  const [progress, setProgress] = useState<StoryProgress>(() => {
    return readStoryProgress();
  });
  const [progressTick, setProgressTick] = useState(0);
  const [badgeToast, setBadgeToast] = useState("");

  const storyChapters = chapters as StoryChapter[];
  const activeChapter =
    storyChapters.find((chapter) => chapter.id === progress.activeChapterId) ??
    storyChapters[0];
  const activeTeacher = characters.find(
    (character) => character.id === activeChapter.teacherId
  );
  const requirementStatus = useMemo(
    () => {
      const legacy=getRequirementStatus(activeChapter);
      if(activeChapter.id==="silver_village"&&chapterResults(restoreChapter(readJson(chapterKey,null))).complete){
        return [{label:"棒銀の里の修行・実戦・感想戦",done:true}];
      }
      return legacy;
    },
    [activeChapter, progressTick]
  );
  const canComplete = requirementStatus.every((item) => item.done);
  const completion = useMemo(() => {
    const completed = storyChapters.filter((chapter) => progress.completed[chapter.id])
      .length;
    return Math.round((completed / storyChapters.length) * 100);
  }, [progress.completed, storyChapters]);

  const saveProgress = (next: StoryProgress) => {
    setProgress(next);
    writeJson(progressKeys.story, next);
  };

  useEffect(() => {
    const sync = () => {
      setProgress(readStoryProgress());
      setProgressTick((value) => value + 1);
    };
    window.addEventListener(PROGRESS_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(PROGRESS_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const activate = (chapter: StoryChapter) => {
    if (!isUnlocked(chapter, progress)) return;
    saveProgress({ ...progress, activeChapterId: chapter.id });
  };

  const completeActive = () => {
    if (progress.completed[activeChapter.id]) return;
    if (!canComplete) {
      setBadgeToast("章の条件を先に達成しましょう。下のボタンから必要な教材へ進めます。");
      return;
    }
    const nextChapter =
      storyChapters.find((chapter) => chapter.unlockAfter === activeChapter.id) ??
      activeChapter;
    const next = {
      activeChapterId: nextChapter.id,
      completed: { ...progress.completed, [activeChapter.id]: true },
      badges: { ...progress.badges, [activeChapter.badgeId]: true },
      affinity: {
        ...(progress.affinity ?? {}),
        [activeChapter.teacherId]: ((progress.affinity ?? {})[activeChapter.teacherId] ?? 0) + 1
      },
      titles: {
        ...(progress.titles ?? {}),
        ...(activeChapter.titleReward ? { [activeChapter.titleReward]: true } : {})
      },
      lastBadgeId: activeChapter.badgeId
    };
    saveProgress(next);
    setBadgeToast(`${activeChapter.titleReward ?? "新しい称号"}を獲得しました。`);
  };

  const startChapterWork = () => {
    if (activeChapter.requirements?.tsumeSolved !== undefined) {
      onStartTsume?.();
      return;
    }
    const lessonId = activeChapter.lessonId ?? activeChapter.requirements?.lessons?.[0];
    if (lessonId) onStartLesson?.(lessonId);
  };

  const resetStory = () => {
    saveProgress({
      activeChapterId: storyChapters[0].id,
      completed: {},
      badges: {},
      affinity: {},
      titles: {}
    });
  };

  return (
    <section className="storyLayout">
      <div
        className="storyHero"
        style={{ backgroundImage: `url(${assets[activeChapter.backgroundId]})` }}
      >
        <div>
          <span className="eyebrow">第{activeChapter.order}章</span>
          <h2>{activeChapter.title}</h2>
          <strong>{activeChapter.subtitle}</strong>
          <p>{activeChapter.summary}</p>
          {activeChapter.eventText && <p className="storyEventText">{activeChapter.eventText}</p>}
        </div>
        {activeTeacher && (
          <img
            src={assets[activeTeacher.assets.happy as AssetKey]}
            alt={`${activeTeacher.name} 立ち絵`}
          />
        )}
      </div>
      {activeChapter.eventImageId && (
        <div className="storyEventImage panel">
          <img src={assets[activeChapter.eventImageId]} alt={`${activeChapter.title} イベント`} />
        </div>
      )}

      <button onClick={startChapterWork} className="storyPrimaryAction">
            {activeChapter.requirements?.tsumeSolved !== undefined
              ? "詰将棋道場へ"
              : "章の教材を開く"}
          </button>
      {activeChapter.id==="silver_village"&&onStartBogin&&<button className="dojoBtn" onClick={onStartBogin}>棒銀の里で稽古する</button>}

      <div className="storyProgressPanel panel">
        <div>
          <div className="panelTitle">ストーリー進行</div>
          <p className="muted">{completion}% 完了</p>
        </div>
        <progress value={completion} max={100} />
        <div className="storyRequirements">
          {requirementStatus.map((item) => (
            <span className={item.done ? "done" : ""} key={item.label}>
              {item.done ? "達成" : "未達"} {item.label}
            </span>
          ))}
        </div>
        <div className="toolbar">
          <button onClick={completeActive} disabled={progress.completed[activeChapter.id]}>
            章を完了
          </button>
          <button className="ghost" onClick={resetStory}>
            進行リセット
          </button>
        </div>
        {badgeToast && <p className="badgeToast">{badgeToast}</p>}
      </div>

      <div className="storyBody">
        <div className="storyChapterGrid">
          {storyChapters.map((chapter) => {
            const unlocked = isUnlocked(chapter, progress);
            const completed = Boolean(progress.completed[chapter.id]);
            return (
              <button
                key={chapter.id}
                className={`storyChapterCard ${chapter.id === activeChapter.id ? "active" : ""}`}
                onClick={() => activate(chapter)}
                disabled={!unlocked}
              >
                <span>{completed ? "完了" : unlocked ? "開放" : "未開放"}</span>
                <strong>
                  {chapter.order}. {chapter.title}
                </strong>
                <small>{chapter.subtitle}</small>
                <p>{chapter.summary}</p>
              </button>
            );
          })}
        </div>

        <aside className="panel badgeShelf">
          <div className="panelTitle">獲得バッジ</div>
          <div className="badgeGrid">
            {["badgeFirstWin", "badgeBogin", "badgeReview"].map((badgeId) => (
              <div
                className={`${progress.badges[badgeId] ? "earned" : ""} ${
                  progress.lastBadgeId === badgeId ? "newBadge" : ""
                }`}
                key={badgeId}
              >
                <img src={assets[badgeId as AssetKey]} alt={`${badgeId} badge`} />
                <span>{progress.badges[badgeId] ? "獲得" : "未獲得"}</span>
              </div>
            ))}
          </div>
          <div className="titleShelf">
            <strong>称号</strong>
            {Object.keys(progress.titles ?? {}).length > 0 ? (
              Object.keys(progress.titles ?? {}).map((title) => (
                <span key={title}>{title}</span>
              ))
            ) : (
              <p className="muted">章を完了すると称号を獲得できます。</p>
            )}
          </div>
          <div className="affinityShelf">
            <strong>なかよし度</strong>
            {characters.map((character) => (
              <span key={character.id}>
                {character.name}: {(progress.affinity ?? {})[character.id] ?? 0}
              </span>
            ))}
          </div>
        </aside>
      </div>
    </section>
  );
}

function isUnlocked(chapter: StoryChapter, progress: StoryProgress): boolean {
  return !chapter.unlockAfter || Boolean(progress.completed[chapter.unlockAfter]);
}

function readStoryProgress(): StoryProgress {
  return readJson<StoryProgress>(progressKeys.story, {
    activeChapterId: (chapters[0] as StoryChapter).id,
    completed: {},
    badges: {},
    affinity: {},
    titles: {}
  });
}

function getRequirementStatus(chapter: StoryChapter) {
  const requirements = chapter.requirements ?? {};
  const lessonProgress = readJson<{ completed: Record<string, boolean> }>(
    progressKeys.lesson,
    { completed: {} }
  );
  const tsumeProgress = readJson<{ solved: Record<string, boolean> }>(
    progressKeys.tsume,
    { solved: {} }
  );
  const gameStats = readJson<{ games: number }>(progressKeys.gameStats, { games: 0 });
  const items: Array<{ label: string; done: boolean }> = [];

  for (const lessonId of requirements.lessons ?? []) {
    items.push({
      label: `教材 ${lessonTitleById.get(lessonId) ?? lessonId}`,
      done: Boolean(lessonProgress.completed[lessonId])
    });
  }
  if (requirements.tsumeSolved !== undefined) {
    const solvedCount = Object.values(tsumeProgress.solved).filter(Boolean).length;
    items.push({
      label: `詰将棋 ${solvedCount}/${requirements.tsumeSolved}`,
      done: solvedCount >= requirements.tsumeSolved
    });
  }
  if (requirements.games !== undefined) {
    items.push({
      label: `対局 ${gameStats.games}/${requirements.games}`,
      done: gameStats.games >= requirements.games
    });
  }

  return items.length > 0 ? items : [{ label: "条件なし", done: true }];
}
