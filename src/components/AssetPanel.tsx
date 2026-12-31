import { useState } from "react";
import assetLibrary from "../data/asset-library.json";
import metadata from "../assets/generated/metadata/metadata.json";
import { assets, AssetKey } from "../data/assets";

const ASSET_PREF_KEY = "syogi-story-trainer.asset-preferences";

interface AssetItem {
  id: string;
  label: string;
  kind: string;
  svg: AssetKey;
  prompt: string;
  license: string;
}

export function AssetPanel() {
  const [format, setFormat] = useState(() => {
    const raw = localStorage.getItem(ASSET_PREF_KEY);
    return raw ? JSON.parse(raw).format ?? "svg" : "svg";
  });
  const items = assetLibrary as AssetItem[];

  const saveFormat = (nextFormat: string) => {
    setFormat(nextFormat);
    localStorage.setItem(
      ASSET_PREF_KEY,
      JSON.stringify({ format: nextFormat, updatedAt: new Date().toISOString() }, null, 2)
    );
  };

  return (
    <section className="assetLayout">
      <div className="panel assetHeader">
        <div>
          <div className="panelTitle">アセット管理</div>
          <p className="muted">
            生成アセット、PNG/WebP変換、プロンプト履歴、ライセンス確認をまとめて確認できます。
          </p>
        </div>
        <div className="segmented">
          {["svg", "png", "webp"].map((item) => (
            <button
              className={format === item ? "active" : ""}
              key={item}
              onClick={() => saveFormat(item)}
            >
              {item.toUpperCase()}
            </button>
          ))}
        </div>
      </div>

      <div className="assetGrid">
        {items.map((item) => (
          <article className="assetCard" key={item.id}>
            <img src={assets[item.svg]} alt={item.label} />
            <div>
              <span>{item.kind}</span>
              <strong>{item.label}</strong>
              <p>{item.prompt}</p>
              <small>{item.license}</small>
            </div>
          </article>
        ))}
      </div>

      <div className="panel assetMetadata">
        <div className="panelTitle">生成メタデータ</div>
        <p>{metadata.assetPolicy}</p>
        <p className="muted">
          `scripts/generate_story_assets.mjs` でSVGを再生成し、
          `scripts/rasterize-assets.mjs` でPNG/WebPを作成します。
        </p>
        <ul>
          {metadata.items.map((item) => (
            <li key={item.id}>
              <strong>{item.id}</strong>
              <span>{item.prompt}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
