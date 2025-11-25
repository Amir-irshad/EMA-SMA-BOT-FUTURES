/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_BINANCE_API_KEY: string
  readonly VITE_BINANCE_SECRET_KEY: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}