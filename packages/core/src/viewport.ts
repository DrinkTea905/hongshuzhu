const MOBILE_VIEWPORT_CONTENT =
  'width=device-width, initial-scale=1.0, maximum-scale=5.0, viewport-fit=cover';

/**
 * Forces a true 1:1 mobile CSS viewport even when the browser/WebView sends a Desktop Chrome UA.
 * This is the foundational fix that eliminates tiny zoomed-out PC fonts on mobile screens.
 */
export function ensureMobileViewport(doc: Document = document): void {
  const head = doc.head || doc.documentElement;
  if (!head) return;

  const existingMetas = Array.from(doc.querySelectorAll<HTMLMetaElement>('meta[name="viewport"]'));
  if (existingMetas.length === 0) {
    const meta = doc.createElement('meta');
    meta.name = 'viewport';
    meta.content = MOBILE_VIEWPORT_CONTENT;
    meta.dataset.hszViewport = '1';
    head.prepend(meta);
    return;
  }

  const primary = existingMetas[0];
  if (primary.content !== MOBILE_VIEWPORT_CONTENT) {
    primary.content = MOBILE_VIEWPORT_CONTENT;
    primary.dataset.hszViewport = '1';
  }
  for (let i = 1; i < existingMetas.length; i++) {
    existingMetas[i].remove();
  }
}
