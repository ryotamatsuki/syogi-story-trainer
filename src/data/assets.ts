import dojoBackground from "../assets/generated/backgrounds/home-dojo.svg";
import boginBackground from "../assets/generated/backgrounds/bogin-village.svg";
import badgeBogin from "../assets/generated/badges/bogin-badge.svg";
import badgeFirstWin from "../assets/generated/badges/first-win-badge.svg";
import badgeReview from "../assets/generated/badges/review-badge.svg";
import castleEvent from "../assets/generated/events/castle-event.svg";
import forestEvent from "../assets/generated/events/forest-event.svg";
import fuPontaHappy from "../assets/generated/characters/fu_ponta/portrait_happy.svg";
import fuPontaPortrait from "../assets/generated/characters/fu_ponta/portrait_default.svg";
import fuPontaThinking from "../assets/generated/characters/fu_ponta/portrait_thinking.svg";
import ginShinobiHappy from "../assets/generated/characters/gin_shinobi/portrait_happy.svg";
import ginShinobiPortrait from "../assets/generated/characters/gin_shinobi/portrait_default.svg";
import ginShinobiThinking from "../assets/generated/characters/gin_shinobi/portrait_thinking.svg";
import mateEvent from "../assets/generated/events/mate-event.svg";
import silverEvent from "../assets/generated/events/silver-event.svg";

export const assets = {
  dojoBackground,
  boginBackground,
  badgeBogin,
  badgeFirstWin,
  badgeReview,
  castleEvent,
  forestEvent,
  fuPontaHappy,
  fuPontaPortrait,
  fuPontaThinking,
  ginShinobiHappy,
  ginShinobiPortrait,
  ginShinobiThinking,
  mateEvent,
  silverEvent
};

export type AssetKey = keyof typeof assets;
