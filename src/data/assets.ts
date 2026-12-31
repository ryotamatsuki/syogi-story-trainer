import dojoBackground from "../assets/komorebi-dojo.webp";
import boginBackground from "../assets/komorebi-village.webp";
import badgeBogin from "../assets/generated/badges/bogin-badge.svg";
import badgeFirstWin from "../assets/generated/badges/first-win-badge.svg";
import badgeReview from "../assets/generated/badges/review-badge.svg";
import castleEvent from "../assets/generated/events/castle-event.svg";
import forestEvent from "../assets/generated/events/forest-event.svg";
import fuPontaHappy from "../assets/komorebi-ponta.webp";
import fuPontaPortrait from "../assets/komorebi-ponta.webp";
import fuPontaThinking from "../assets/komorebi-ponta.webp";
import ginShinobiHappy from "../assets/komorebi-shinobi.webp";
import ginShinobiPortrait from "../assets/komorebi-shinobi.webp";
import ginShinobiThinking from "../assets/komorebi-shinobi.webp";
import mateEvent from "../assets/generated/events/mate-event.svg";
import silverEvent from "../assets/komorebi-village.webp";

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
