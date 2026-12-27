import { Collapsible } from '@kobalte/core/collapsible';
import { Tabs } from '@kobalte/core/tabs';
import { createEffect, createSignal, For, onCleanup, Show } from 'solid-js';
import {
  clearHistory,
  deleteHistoryEntry,
  watchHistory,
  type HistoryEntry,
  type HistoryFilter,
} from '../history';
import { LABELS } from '../labels';

const FILTERS: { value: HistoryFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'verified-trusted', label: 'Verified' },
  { value: 'verified-untrusted', label: 'Unrecognised' },
  { value: 'unsigned', label: 'No provenance' },
  { value: 'issues', label: 'Issues' },
];

const tabTriggerClass =
  'relative z-10 flex-1 cursor-pointer whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-medium text-zinc-500 transition-colors data-[selected]:text-white hover:text-zinc-300';

/** A live, filterable view over the Dexie-backed verification history. */
export function HistoryPanel(props: { onSelect?: (entry: HistoryEntry) => void }) {
  const [open, setOpen] = createSignal(false);
  const [filter, setFilter] = createSignal<HistoryFilter>('all');
  const [entries, setEntries] = createSignal<HistoryEntry[]>([]);

  // Re-subscribe to the (filtered) live query whenever the panel is open;
  // the query itself keeps `entries` current as rows are added or removed.
  createEffect(
    () => [open(), filter()] as const,
    ([isOpen, f]) => {
      if (!isOpen) return;
      onCleanup(watchHistory(f, setEntries));
    },
  );

  async function handleClear() {
    await clearHistory();
  }

  async function handleDelete(event: MouseEvent, id: number) {
    event.stopPropagation();
    await deleteHistoryEntry(id);
  }

  return (
    <Collapsible open={open()} onOpenChange={setOpen} class="border-t border-zinc-800 mt-8 pt-6">
      <Collapsible.Trigger class="flex cursor-pointer items-center gap-2 text-sm text-zinc-500 hover:text-zinc-300 transition-colors">
        <span class="transition-transform duration-200 data-[expanded]:rotate-90" aria-hidden="true">
          ›
        </span>
        History ({entries().length})
      </Collapsible.Trigger>

      <Collapsible.Content>
        <Tabs value={filter()} onChange={(value: string) => setFilter(value as HistoryFilter)}>
          <Tabs.List class="relative mt-3 flex gap-1 overflow-x-auto rounded-lg bg-zinc-900 p-1">
            <For each={FILTERS}>
              {(f) => (
                <Tabs.Trigger value={f.value} class={tabTriggerClass}>
                  {f.label}
                </Tabs.Trigger>
              )}
            </For>
            <Tabs.Indicator class="absolute inset-y-1 rounded-md bg-zinc-700 transition-all duration-200" />
          </Tabs.List>
        </Tabs>

        <Show
          when={entries().length > 0}
          fallback={<p class="mt-2 text-sm text-zinc-500">No history yet.</p>}
        >
          <div class="mt-2 space-y-1">
            <For each={entries()}>
              {(entry) => {
                const label = () => LABELS[entry.state];
                return (
                  <div class="group flex items-center gap-2 rounded-lg bg-zinc-900 px-3 py-2.5 text-sm">
                    <button
                      type="button"
                      onClick={() => props.onSelect?.(entry)}
                      class="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left"
                    >
                      <span
                        class={[
                          'flex size-5 flex-none items-center justify-center rounded-full text-xs font-bold',
                          label().badge,
                        ]}
                        aria-hidden="true"
                      >
                        {label().icon}
                      </span>
                      <span class="flex-1 truncate text-zinc-300">{entry.name}</span>
                      <span class="shrink-0 text-zinc-500 text-xs">
                        {new Date(entry.timestamp).toLocaleDateString()}
                      </span>
                    </button>
                    <button
                      type="button"
                      aria-label={`Remove ${entry.name} from history`}
                      onClick={(e) => void handleDelete(e, entry.id!)}
                      class="shrink-0 cursor-pointer px-1 text-zinc-600 opacity-0 transition-opacity hover:text-rose-400 focus-visible:opacity-100 group-hover:opacity-100"
                    >
                      ✕
                    </button>
                  </div>
                );
              }}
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
      </Collapsible.Content>
    </Collapsible>
  );
}
