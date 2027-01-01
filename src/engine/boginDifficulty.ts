import type { EngineSettings } from "./engineClient";

export type BoginDifficulty = "intro" | "easy" | "normal";

// Chapter presets only. Free play and the legacy teaching mode retain the
// user's normal engine settings. Both strength levels use the same selector.
export function boginSearchSettings(settings: EngineSettings, difficulty: BoginDifficulty): EngineSettings {
  return {
    ...settings,
    multiPV: 8,
    moveTimeMs: difficulty === "easy" ? 100 : 700,
    randomness: 0,
    characterStyle: "balanced"
  };
}
