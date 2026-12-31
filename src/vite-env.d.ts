/// <reference types="vite/client" />

declare global {
  interface Window {
    __TAURI_INTERNALS__?: unknown;
  }
}

declare module "*.svg" {
  const src: string;
  export default src;
}

export {};
