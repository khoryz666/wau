/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** "true" builds the in-browser demo backend instead of the HTTP client. */
  readonly VITE_DEMO?: string;
}
