import type { PageItem } from '../types';

function findItems(): PageItem[] {
  const items: PageItem[] = [];

  // Find images
  for (const img of document.querySelectorAll('img[src]')) {
    const src = (img as HTMLImageElement).src;
    if (src && src.startsWith('http')) items.push({ url: src, kind: 'image' });
  }

  // Find C2PA article manifest links
  // C2PA HTML embedding: <link type="application/c2pa" href="...">
  for (const link of document.querySelectorAll('link[type="application/c2pa"][href]')) {
    const href = (link as HTMLLinkElement).href;
    if (href) {
      items.push({ url: location.href, kind: 'article', manifestUrl: href });
    }
  }

  return items;
}

export default defineContentScript({
  matches: ['<all_urls>'],
  main() {
    const items = findItems();
    if (items.length === 0) return;
    chrome.runtime.sendMessage({ type: 'page-items', items });
  },
});
