# リリース準備チェックリスト

## 配布形態

- 製品名: 将棋ストーリー道場
- 標準配布: やねうら王外部指定版
- オプション配布: エンジン同梱版
- 設定ファイル: `release-config.json`
- 更新マニフェスト: `release/latest.json`

## インストーラ

- `build-windows.bat` でMSI/NSISを生成する。
- `LICENSE_NOTICES.md` を同梱ライセンス表示の原本にする。
- 日本語製品名で生成できるか、生成後に `src-tauri/target/release/bundle` を確認する。

## コード署名

署名用証明書がある場合:

```powershell
$password = Read-Host -AsSecureString "PFX password"
powershell -ExecutionPolicy Bypass -File scripts\sign-windows.ps1 -CertificatePath path\to\cert.pfx -CertificatePassword $password
```

## 自動アップデート

- `release/latest.json` を公開URLに配置する。
- 署名後のURLとsignatureをマニフェストに反映する。
- 設定画面のリリース方針で外部指定版/同梱版の違いを確認する。

## リリース前確認

- `npm.cmd run build`
- `cargo check`
- `node scripts\smoke-story-tsume.mjs`
- `node scripts\rasterize-assets.mjs`
