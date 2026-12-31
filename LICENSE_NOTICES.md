# License Notices

## Shogi Story Trainer

This repository contains the Tauri/React learning application code and locally generated UI assets for the shogi trainer prototype.

## YaneuraOu and NNUE Evaluation Files

YaneuraOu engine binaries and NNUE evaluation files are not bundled by the application installer. Users select their own local USI-compatible engine executable and evaluation directory from the settings screen.

When distributing an engine or evaluation file separately, follow the license terms published by that engine/evaluation-file author. In this project, the expected runtime layout is:

```text
<engine folder>/
  YaneuraOu_*.exe
  eval/
    nn.bin
```

## Third-Party Packages

The app is built with React, Vite, TypeScript, Tauri, and Rust crates resolved by Cargo. Review `package-lock.json` and `src-tauri/Cargo.lock` for the exact dependency versions used in a release build.

## Distribution Note

Release builds should keep engine configuration user-selectable. Do not hardcode or bundle a third-party engine unless its license and redistribution conditions have been reviewed for that release.
