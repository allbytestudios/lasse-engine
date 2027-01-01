// The page inside every frame that runs someone's code. The frame has to be made with sandbox="allow-scripts" and nothing more.

/**
 * What the code may do, whatever the site around it allows: nothing leaves the frame, and nothing comes in. `blob:` is how the files of a project are loaded.
 * A frame can still go to another address by itself. Only the site's own policy can stop that, with `frame-src 'self'`.
 */
const policy = (script: string) => [
  "default-src 'none'", `script-src ${script} blob: 'wasm-unsafe-eval'`, "worker-src blob:", "style-src 'unsafe-inline'", "img-src data: blob:", "media-src data: blob:",
  "font-src data: blob:", "connect-src data: blob:", "form-action 'none'", "base-uri 'none'",
].join("; ");

/**
 * With `hash`, only exactly this script can be written into the page or into a frame inside it, so code can't make a fresh frame for itself, where the things that
 * `lockFrame` took away are back. Without it, the code must only run in workers, which can't read the page.
 */
export function closedPage({ script, hash, style = "" }: { script: string; hash?: string; style?: string }): string {
  const once = hash === undefined ? [...crypto.getRandomValues(new Uint8Array(16))].map((byte) => byte.toString(16).padStart(2, "0")).join("") : undefined;
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${policy(once ? `'nonce-${once}'` : `'${hash}'`)}">`
    + `<style>${style}</style></head><body><script${once ? ` nonce="${once}"` : ""}>${script}</script></body></html>`;
}
