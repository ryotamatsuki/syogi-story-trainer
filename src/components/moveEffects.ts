import { useEffect, useRef, useState } from "react";
import { readJson, writeJson } from "../domain/progress";

const effectsKey = "syogi-story-trainer.move-effects";
export const moveEffectsEnabled = () => readJson(effectsKey, true);
export const saveMoveEffects = (enabled: boolean) => writeJson(effectsKey, enabled);

export function useMoveEffect(duration: number) {
  const [active, setActive] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  function play() {
    if (!moveEffectsEnabled()) return;
    clearTimeout(timer.current);
    setActive(true);
    timer.current = setTimeout(() => setActive(false), duration);
  }

  return { active, play };
}
