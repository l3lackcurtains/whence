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

const STATE_DOT: Record<TrustState, string> = {
  'verified-trusted': 'bg-emerald-500',
  'verified-untrusted': 'bg-amber-500',
  unsigned: 'bg-zinc-600',
  invalid: 'bg-rose-500',
  tampered: 'bg-rose-500',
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
    <div class="border-t border-zinc-800 mt-8 pt-6">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        class="flex items-center gap-2 text-sm text-zinc-500 hover:text-zinc-300 transition-colors"
      >
        <span class={['transition-transform', { 'rotate-90': open() }]}>›</span>
        History ({entries().length})
      </button>

      <Show when={open()}>
        <Show
          when={entries().length > 0}
          fallback={<p class="mt-2 text-sm text-zinc-500">No history yet.</p>}
        >
          <div class="mt-2 space-y-1">
            <For each={entries()}>
              {(entry) => (
                <div class="flex items-center gap-3 rounded-lg bg-zinc-900 px-3 py-2.5 text-sm">
                  <span
                    class={[
                      'flex size-5 items-center justify-center rounded-full text-xs font-bold text-white flex-none',
                      STATE_DOT[entry.state as TrustState],
                    ]}
                    aria-hidden="true"
                  >
                    {STATE_ICON[entry.state as TrustState]}
                  </span>
                  <span class="flex-1 truncate text-zinc-300">{entry.name}</span>
                  <span class="shrink-0 text-zinc-500 text-xs">
                    {new Date(entry.timestamp).toLocaleDateString()}
                  </span>
                </div>
              )}
            </For>
          </div>
          <button
            type="button"
            onClick={() => void handleClear()}
            class="mt-2 text-xs text-zinc-500 hover:text-rose-400 transition-colors"
          >
            Clear history
          </button>
        </Show>
      </Show>
    </div>
  );
}
