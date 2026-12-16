// Static import — Vite resolves '/wasm' via the alias in wxt.config.ts and bundles
// the JS glue.  The .wasm binary is NOT bundled as a Vite asset; instead it is
// copied to public/ by the 'build:before' hook and served at the extension root.
import init, { verify, verify_article } from '/wasm/whence_wasm.js';
import type { ItemResult, PageItem, PageVerdict, TrustState } from '../types';
import { combine } from '../types';

// Tab state
const verdicts = new Map<number, PageVerdict>();

const BADGE_COLORS: Record<TrustState, string> = {
  'verified-trusted': '#059669',
  'verified-untrusted': '#d97706',
  unsigned: '#6b7280',
  invalid: '#dc2626',
  tampered: '#dc2626',
};

const BADGE_TEXT: Record<TrustState, string> = {
  'verified-trusted': '✓',
  'verified-untrusted': '!',
  unsigned: '?',
  invalid: '✕',
  tampered: '✕',
};

function updateBadge(tabId: number, verdict: PageVerdict) {
  const state = verdict.state;
  chrome.action.setBadgeText({ tabId, text: verdict.pending > 0 ? '…' : BADGE_TEXT[state] });
  chrome.action.setBadgeBackgroundColor({ tabId, color: BADGE_COLORS[state] });
}

// Pass the explicit extension URL so wasm-bindgen's init() doesn't try to derive
// the binary path from import.meta.url (which points to the bundled .js, not the
// .wasm).  The binary was placed at the extension root by the build:before hook.
const wasmReady = init(chrome.runtime.getURL('whence_wasm_bg.wasm'));

async function verifyItem(item: PageItem): Promise<ItemResult> {
  try {
    await wasmReady;
    if (item.kind === 'article' && item.manifestUrl) {
      const [manifestRes, htmlRes] = await Promise.all([
        fetch(item.manifestUrl),
        fetch(item.url),
      ]);
      const [manifestBytes, html] = await Promise.all([
        manifestRes.arrayBuffer(),
        htmlRes.text(),
      ]);
      const json = verify_article(html, new Uint8Array(manifestBytes), item.url ?? undefined, undefined);
      const report = JSON.parse(json);
      const signer = report.signer ? (report.signer.display_name ?? report.signer.org ?? null) : null;
      return { url: item.url, kind: item.kind, state: report.state, signer, editCount: (report.edit_chain ?? []).length };
    } else {
      const res = await fetch(item.url);
      const bytes = await res.arrayBuffer();
      const contentType = res.headers.get('content-type') ?? 'image/jpeg';
      const json = verify(new Uint8Array(bytes), contentType, undefined);
      const report = JSON.parse(json);
      const signer = report.signer ? (report.signer.display_name ?? report.signer.org ?? null) : null;
      return { url: item.url, kind: item.kind, state: report.state, signer, editCount: (report.edit_chain ?? []).length };
    }
  } catch (err) {
    return { url: item.url, kind: item.kind, state: 'unsigned', error: String(err) };
  }
}

export default defineBackground(() => {
  chrome.runtime.onMessage.addListener(
    (message: { type: string; items?: PageItem[] }, sender) => {
      if (message.type !== 'page-items' || !message.items?.length || !sender.tab?.id) return;
      const tabId = sender.tab.id;

      const items = message.items.slice(0, 50);
      let worstState: TrustState = 'unsigned';
      const results: ItemResult[] = [];

      verdicts.set(tabId, { state: 'unsigned', items: [], pending: items.length });
      updateBadge(tabId, verdicts.get(tabId)!);

      for (const item of items) {
        verifyItem(item).then((result) => {
          results.push(result);
          worstState = combine(worstState, result.state);
          const pending = items.length - results.length;
          const verdict: PageVerdict = { state: worstState, items: [...results], pending };
          verdicts.set(tabId, verdict);
          updateBadge(tabId, verdict);
        });
      }
    },
  );

  chrome.runtime.onMessage.addListener((message: { type: string }, sender, sendResponse) => {
    if (message.type !== 'get-verdict') return;
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const tabId = tabs[0]?.id;
      sendResponse(tabId ? (verdicts.get(tabId) ?? null) : null);
    });
    return true;
  });
});
