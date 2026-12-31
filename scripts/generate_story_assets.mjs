import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const root = process.cwd();
const out = (...parts) => join(root, "src", "assets", "generated", ...parts);

function writeAsset(path, content) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content.trimStart(), "utf8");
}

function character({
  id,
  label,
  mood,
  bgA,
  bgB,
  robeA,
  robeB,
  hair,
  accessory,
  mouth,
  eyes
}) {
  const spark = mood === "happy" ? 1 : 0.55;
  const thinking = mood === "thinking";
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 900" role="img" aria-label="${label}">
  <defs>
    <linearGradient id="${id}-bg" x1="0" x2="1" y1="0" y2="1">
      <stop offset="0" stop-color="${bgA}"/>
      <stop offset="1" stop-color="${bgB}"/>
    </linearGradient>
    <linearGradient id="${id}-robe" x1="0" x2="1" y1="0" y2="1">
      <stop offset="0" stop-color="${robeA}"/>
      <stop offset="1" stop-color="${robeB}"/>
    </linearGradient>
    <radialGradient id="${id}-face" cx=".48" cy=".35" r=".72">
      <stop offset="0" stop-color="#ffe2bf"/>
      <stop offset=".72" stop-color="#f1b17f"/>
      <stop offset="1" stop-color="#c9795e"/>
    </radialGradient>
    <filter id="${id}-shadow" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="0" dy="18" stdDeviation="18" flood-color="#392315" flood-opacity=".22"/>
    </filter>
    <pattern id="${id}-cloth" width="34" height="34" patternUnits="userSpaceOnUse">
      <path d="M0 34L34 0M-8 8L8-8M26 42L42 26" stroke="#fff7dc" stroke-opacity=".16" stroke-width="5"/>
    </pattern>
  </defs>
  <rect width="720" height="900" rx="54" fill="url(#${id}-bg)"/>
  <circle cx="112" cy="118" r="66" fill="#fff4bf" opacity=".65"/>
  <circle cx="600" cy="168" r="92" fill="#ffffff" opacity=".12"/>
  <path d="M88 792c98-70 190-92 276-66 80-54 174-48 270 18v156H88z" fill="#1d5e53" opacity=".16"/>
  <g opacity="${spark}">
    <path d="M116 250l18 36 40 6-29 28 7 40-36-19-36 19 7-40-29-28 40-6z" fill="#fff7c9" opacity=".72"/>
    <path d="M585 420l12 23 26 4-19 18 5 26-24-12-23 12 4-26-19-18 26-4z" fill="#fff7c9" opacity=".56"/>
  </g>
  <g filter="url(#${id}-shadow)">
    <path d="M178 842c8-202 72-310 182-326 112 16 175 124 182 326z" fill="url(#${id}-robe)"/>
    <path d="M178 842c8-202 72-310 182-326 112 16 175 124 182 326z" fill="url(#${id}-cloth)" opacity=".78"/>
    <path d="M238 548c54 34 188 34 244 0 14 72-6 137-122 154-116-17-136-82-122-154z" fill="#fff4d8" opacity=".9"/>
    <circle cx="360" cy="330" r="152" fill="url(#${id}-face)"/>
    <path d="M210 326c16-128 78-204 164-204 92 0 152 80 162 204-103-53-216-54-326 0z" fill="${hair}"/>
    <path d="M246 322c22-72 68-116 136-132 58 18 92 58 111 119-79-35-162-34-247 13z" fill="#ffffff" opacity=".08"/>
    <circle cx="304" cy="342" r="${eyes === "smile" ? 11 : 18}" fill="#241814"/>
    <circle cx="420" cy="342" r="${eyes === "smile" ? 11 : 18}" fill="#241814"/>
    ${eyes === "smile" ? '<path d="M285 340c14-16 28-16 42 0M401 340c14-16 28-16 42 0" fill="none" stroke="#241814" stroke-width="9" stroke-linecap="round"/>' : '<circle cx="298" cy="335" r="5" fill="#fff8e6"/><circle cx="414" cy="335" r="5" fill="#fff8e6"/>'}
    <path d="${mouth}" fill="none" stroke="#8d3f36" stroke-width="13" stroke-linecap="round"/>
    <path d="M286 442c45 36 103 36 148 0" fill="none" stroke="#b75a45" stroke-width="8" stroke-linecap="round" opacity=".28"/>
    <path d="${accessory}" fill="#f7d28b" stroke="#66432c" stroke-width="10" stroke-linejoin="round"/>
    ${thinking ? '<path d="M520 238c48-50 112-28 116 24 4 52-58 83-104 52" fill="#fffaf0" opacity=".78"/><circle cx="536" cy="344" r="13" fill="#fffaf0" opacity=".78"/><circle cx="508" cy="374" r="8" fill="#fffaf0" opacity=".78"/>' : ""}
    <path d="M250 612h220" stroke="#ffe9b8" stroke-width="18" stroke-linecap="round" opacity=".74"/>
    <path d="M250 656h220" stroke="#37261f" stroke-width="8" stroke-linecap="round" opacity=".25"/>
  </g>
</svg>`;
}

function background({ id, label, skyA, skyB, floorA, floorB, accent, banner }) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900" role="img" aria-label="${label}">
  <defs>
    <linearGradient id="${id}-sky" x1="0" x2="0" y1="0" y2="1">
      <stop offset="0" stop-color="${skyA}"/>
      <stop offset=".62" stop-color="${skyB}"/>
      <stop offset="1" stop-color="#f7f1dc"/>
    </linearGradient>
    <linearGradient id="${id}-floor" x1="0" x2="0" y1="0" y2="1">
      <stop offset="0" stop-color="${floorA}"/>
      <stop offset="1" stop-color="${floorB}"/>
    </linearGradient>
    <pattern id="${id}-tatami" width="96" height="48" patternUnits="userSpaceOnUse">
      <rect width="96" height="48" fill="#d7b875"/>
      <path d="M0 0h96M0 48h96M0 0v48M96 0v48" stroke="#886b3d" stroke-opacity=".28" stroke-width="3"/>
      <path d="M18 8h60M18 24h60M18 40h60" stroke="#fff3c4" stroke-opacity=".2" stroke-width="2"/>
    </pattern>
  </defs>
  <rect width="1600" height="900" fill="url(#${id}-sky)"/>
  <circle cx="210" cy="150" r="86" fill="#fff0aa" opacity=".82"/>
  <path d="M0 476h1600v424H0z" fill="url(#${id}-floor)"/>
  <path d="M120 476h1360v424H120z" fill="url(#${id}-tatami)" opacity=".88"/>
  <path d="M120 470L800 170l680 300z" fill="#5c3428"/>
  <path d="M238 474L800 224l562 250z" fill="#a95737"/>
  <rect x="260" y="418" width="1080" height="326" rx="24" fill="#e8ca86"/>
  <rect x="355" y="504" width="890" height="172" rx="18" fill="#bc8150"/>
  <g stroke="#6a422b" stroke-width="4" opacity=".38">
    <path d="M365 540h870M365 588h870M365 636h870"/>
    <path d="M454 504v172M543 504v172M632 504v172M721 504v172M810 504v172M899 504v172M988 504v172M1077 504v172M1166 504v172"/>
  </g>
  <g transform="translate(270 276)">
    <path d="M0 0h172v204H0z" fill="${accent}" opacity=".88"/>
    <path d="M0 0h172" stroke="#fff8d5" stroke-width="12"/>
    <path d="M86 40l42 38-16 74H60L44 78z" fill="#f7e1a8" stroke="#4c3428" stroke-width="8"/>
    <path d="M62 104h48" stroke="#4c3428" stroke-width="14" stroke-linecap="round"/>
  </g>
  <g transform="translate(1156 276)">
    <path d="M0 0h172v204H0z" fill="${accent}" opacity=".72"/>
    <path d="M0 0h172" stroke="#fff8d5" stroke-width="12"/>
    <path d="M86 40l42 38-16 74H60L44 78z" fill="#f7e1a8" stroke="#4c3428" stroke-width="8"/>
    <path d="M62 104h48" stroke="#4c3428" stroke-width="14" stroke-linecap="round"/>
  </g>
  <rect x="650" y="292" width="300" height="88" rx="16" fill="#fff8df" opacity=".9"/>
  <path d="${banner}" fill="${accent}" opacity=".24"/>
  <path d="M80 805c260-76 496-76 708 0 226-82 470-82 732 0v95H80z" fill="#316f63" opacity=".26"/>
</svg>`;
}

function badge({ id, label, a, b, icon }) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" role="img" aria-label="${label}">
  <defs>
    <linearGradient id="${id}-ring" x1="0" x2="1" y1="0" y2="1">
      <stop offset="0" stop-color="${a}"/>
      <stop offset="1" stop-color="${b}"/>
    </linearGradient>
    <filter id="${id}-shadow" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="0" dy="12" stdDeviation="12" flood-color="#2a1b14" flood-opacity=".24"/>
    </filter>
  </defs>
  <circle cx="256" cy="256" r="236" fill="#fff7da"/>
  <circle cx="256" cy="256" r="212" fill="url(#${id}-ring)" filter="url(#${id}-shadow)"/>
  <circle cx="256" cy="256" r="166" fill="#fff8df" opacity=".94"/>
  <path d="M256 86l38 78 86 12-62 61 15 86-77-41-77 41 15-86-62-61 86-12z" fill="#ffd870" opacity=".72"/>
  <path d="${icon}" fill="#f5d28e" stroke="#35251c" stroke-width="18" stroke-linejoin="round"/>
  <path d="M166 370c52 38 128 48 180 0" fill="none" stroke="#35251c" stroke-width="16" stroke-linecap="round" opacity=".22"/>
</svg>`;
}

const assets = [
  ["characters/fu_ponta/portrait_default.svg", character({
    id: "fu-default",
    label: "歩のポン太 通常",
    mood: "default",
    bgA: "#f8d893",
    bgB: "#79bea2",
    robeA: "#287b6d",
    robeB: "#e49343",
    hair: "#533822",
    accessory: "M302 582h116l24 104-82 62-82-62z",
    mouth: "M306 410c30 24 76 24 106 0",
    eyes: "open"
  })],
  ["characters/fu_ponta/portrait_happy.svg", character({
    id: "fu-happy",
    label: "歩のポン太 うれしい",
    mood: "happy",
    bgA: "#ffe29a",
    bgB: "#76c58e",
    robeA: "#2b8d76",
    robeB: "#f0a14c",
    hair: "#52351f",
    accessory: "M300 582h120l26 106-86 64-86-64z",
    mouth: "M298 402c36 44 92 44 128 0",
    eyes: "smile"
  })],
  ["characters/fu_ponta/portrait_thinking.svg", character({
    id: "fu-thinking",
    label: "歩のポン太 考え中",
    mood: "thinking",
    bgA: "#e8dca7",
    bgB: "#8fb5ab",
    robeA: "#2c756d",
    robeB: "#c9944d",
    hair: "#4b3422",
    accessory: "M302 582h116l24 104-82 62-82-62z",
    mouth: "M320 416c24 10 56 10 80 0",
    eyes: "open"
  })],
  ["characters/gin_shinobi/portrait_default.svg", character({
    id: "gin-default",
    label: "銀のしのび丸 通常",
    mood: "default",
    bgA: "#dce7ef",
    bgB: "#64a7a1",
    robeA: "#5c6e87",
    robeB: "#2b7d78",
    hair: "#273345",
    accessory: "M278 578h164l-18 106-64 62-64-62z",
    mouth: "M306 410c30 24 76 24 106 0",
    eyes: "open"
  })],
  ["characters/gin_shinobi/portrait_happy.svg", character({
    id: "gin-happy",
    label: "銀のしのび丸 うれしい",
    mood: "happy",
    bgA: "#e7eef3",
    bgB: "#69beb6",
    robeA: "#687894",
    robeB: "#2f9088",
    hair: "#273345",
    accessory: "M278 578h164l-18 106-64 62-64-62z",
    mouth: "M300 402c34 42 88 42 122 0",
    eyes: "smile"
  })],
  ["characters/gin_shinobi/portrait_thinking.svg", character({
    id: "gin-thinking",
    label: "銀のしのび丸 考え中",
    mood: "thinking",
    bgA: "#d6e3ee",
    bgB: "#7ca7aa",
    robeA: "#5d6980",
    robeB: "#2c7776",
    hair: "#273345",
    accessory: "M278 578h164l-18 106-64 62-64-62z",
    mouth: "M320 416c24 10 56 10 80 0",
    eyes: "open"
  })],
  ["backgrounds/home-dojo.svg", background({
    id: "dojo",
    label: "将棋王国の道場背景",
    skyA: "#f7d58f",
    skyB: "#eaf0df",
    floorA: "#c9955d",
    floorB: "#805334",
    accent: "#317d70",
    banner: "M0 742c240-80 482-72 720 24 270-96 560-96 880 0v134H0z"
  })],
  ["backgrounds/bogin-village.svg", background({
    id: "bogin",
    label: "棒銀の里 背景",
    skyA: "#dbe8ef",
    skyB: "#edf3e9",
    floorA: "#c9a069",
    floorB: "#74513c",
    accent: "#6e8198",
    banner: "M0 760c210-114 420-120 640-18 286-132 590-132 960 0v158H0z"
  })],
  ["badges/bogin-badge.svg", badge({
    id: "bogin-badge",
    label: "棒銀バッジ",
    a: "#8da2b7",
    b: "#3f7f89",
    icon: "M164 138h184l45 164-137 96-137-96zM198 264h116M256 174v194"
  })],
  ["badges/first-win-badge.svg", badge({
    id: "first-win",
    label: "初勝利バッジ",
    a: "#f5b85f",
    b: "#2f8d72",
    icon: "M256 122l92 86-28 154H192l-28-154zM206 260h100M256 182v132"
  })],
  ["badges/review-badge.svg", badge({
    id: "review-badge",
    label: "復習バッジ",
    a: "#7bbfa6",
    b: "#c28d4b",
    icon: "M170 156h172c28 0 50 22 50 50v128c0 28-22 50-50 50H170zM204 214h120M204 262h146M204 310h90"
  })]
];

for (const [path, content] of assets) {
  writeAsset(out(path), content);
}

writeAsset(
  out("metadata", "metadata.json"),
  JSON.stringify(
    {
      createdFor: "AI情報判断・ストーリー学習付き将棋アプリ",
      assetPolicy:
        "既存作品・既存キャラクター・特定作家に依存しない、プロジェクト固有のオリジナルアセット。",
      generationMode:
        "Codex generated structured SVG production assets. Prompts are preserved for future raster AI generation replacement.",
      items: [
        {
          id: "fu_ponta",
          files: [
            "src/assets/generated/characters/fu_ponta/portrait_default.svg",
            "src/assets/generated/characters/fu_ponta/portrait_happy.svg",
            "src/assets/generated/characters/fu_ponta/portrait_thinking.svg"
          ],
          prompt:
            "Original child-friendly shogi pawn guide character, warm manga-game illustration, tan and green clothing, pawn-shaped charm, no existing characters, no text."
        },
        {
          id: "gin_shinobi",
          files: [
            "src/assets/generated/characters/gin_shinobi/portrait_default.svg",
            "src/assets/generated/characters/gin_shinobi/portrait_happy.svg",
            "src/assets/generated/characters/gin_shinobi/portrait_thinking.svg"
          ],
          prompt:
            "Original shogi silver-general teacher character, friendly ninja-inspired outfit, silver and teal accents, child-safe manga-game illustration, no existing characters, no text."
        },
        {
          id: "backgrounds",
          files: [
            "src/assets/generated/backgrounds/home-dojo.svg",
            "src/assets/generated/backgrounds/bogin-village.svg"
          ],
          prompt:
            "Warm shogi learning dojo and silver strategy village, original fantasy education scene, polished children game background, no logos, no text."
        },
        {
          id: "badges",
          files: [
            "src/assets/generated/badges/bogin-badge.svg",
            "src/assets/generated/badges/first-win-badge.svg",
            "src/assets/generated/badges/review-badge.svg"
          ],
          prompt:
            "Original shogi lesson achievement badges, polished game UI reward icons, no text, no trademarked motifs."
        }
      ]
    },
    null,
    2
  )
);

console.log(`Generated ${assets.length} story assets.`);
