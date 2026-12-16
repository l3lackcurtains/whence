import { createEffect, createSignal, For, Show } from 'solid-js';
import { getHistory, clearHistory, type HistoryEntry } from '../history';
import type { TrustState } from '../report';

const STATE_ICON: Record<TrustState, string> = {
  'verified-trusted': '✓',
  'verified-untrusted': '!',
  unsigned: '?',
  invalid: '✕',
  tampered: '✕',
};

const STATE_BADGE: Record<TrustState, string> = {
  'verified-trusted': 'bg-emerald-700 dark:bg-emerald-500 dark:text-emerald-950',
  'verified-untrusted': 'bg-amber-700 dark:bg-amber-400 dark:text-amber-950',
  unsigned: 'bg-slate-600 dark:bg-slate-400 dark:text-slate-950',
  invalid: 'bg-red-700 dark:bg-red-400 dark:text-red-950',
  tampered: 'bg-red-700 dark:bg-red-400 dark:text-red-950',
};

export function HistoryPanel() {
  const [open, setOpen] = createSignal(false);
  const [entries, setEntries] = createSignal<HistoryEntry[]>([]);

  // Reload when panel opens
  createEffect(
    () => open(),
    (isOpen) => {
      if (isOpen) {
        getHistory().then(setEntries);
      }
    },
  );

  async function handleClear() {
    await clearHistory();
    setEntries([]);
  }

  return (
    <div class="mt-6 border-t border-stone-200 dark:border-stone-800 pt-4">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        class="flex items-center gap-2 text-sm text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100"
      >
        <span class={['transition-transform', { 'rotate-90': open() }]}>›</span>
        History ({entries().length})
      </button>

      <Show when={open()}>
        <Show
          when={entries().length > 0}
          fallback={<p class="mt-2 text-sm text-stone-500">No history yet.</p>}
        >
          <div class="mt-2 space-y-1">
            <For each={entries()}>
              {(entry) => (
                <div class="flex items-center gap-2 rounded-md bg-stone-100 dark:bg-stone-900 px-3 py-2 text-sm">
                  <span
                    class={[
                      'flex h-5 w-5 items-center justify-center rounded-full text-xs font-bold text-white',
                      STATE_BADGE[entry.state as TrustState],
                    ]}
                  >
                    {STATE_ICON[entry.state as TrustState]}
                  </span>
                  <span class="flex-1 truncate">{entry.name}</span>
                  <span class="shrink-0 text-stone-400 text-xs">
                    {new Date(entry.timestamp).toLocaleDateString()}
                  </span>
                </div>
              )}
            </For>
          </div>
          <button
            type="button"
            onClick={() => void handleClear()}
            class="mt-2 text-xs text-stone-500 hover:text-red-600 dark:hover:text-red-400"
          >
            Clear history
          </button>
        </Show>
      </Show>
    </div>
  );
}
