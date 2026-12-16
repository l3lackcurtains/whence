/** Largest HTML page the article form will read (matches the Rust limit). */
export const MAX_HTML_BYTES = 8 * 1024 * 1024;
/** Largest manifest the article form will read (matches the Rust limit). */
export const MAX_MANIFEST_BYTES = 1024 * 1024;

/** Largest file the app will read. Larger files are refused, not truncated. */
export const MAX_BYTES = 64 * 1024 * 1024;

const BY_EXTENSION: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  tif: "image/tiff",
  tiff: "image/tiff",
  avif: "image/avif",
  heic: "image/heic",
  mp4: "video/mp4",
  mov: "video/quicktime",
  wav: "audio/wav",
  mp3: "audio/mpeg",
  pdf: "application/pdf",
  txt: "text/plain",
  md: "text/markdown",
  markdown: "text/markdown",
  yaml: "application/yaml",
  yml: "application/yaml",
  toml: "application/toml",
  css: "text/css",
  js: "text/javascript",
  mjs: "text/javascript",
  py: "text/x-python",
  sql: "application/sql",
  tex: "application/x-tex",
  vtt: "text/vtt",
  rss: "application/rss+xml",
  atom: "application/atom+xml",
};

const SUPPORTED = new Set(Object.values(BY_EXTENSION));

/** The MIME type to verify as, or null if the file type is not supported. */
export function mimeFor(name: string, declared: string): string | null {
  const dot = name.lastIndexOf(".");
  const ext = dot >= 0 ? name.slice(dot + 1).toLowerCase() : "";
  return BY_EXTENSION[ext] ?? (SUPPORTED.has(declared) ? declared : null);
}
