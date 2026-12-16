import { createSignal, Show } from 'solid-js';

export function DropZone(props: { busy: boolean; onFile: (file: File) => void }) {
  const [over, setOver] = createSignal(false);
  let input!: HTMLInputElement;

  function onDrop(event: DragEvent) {
    event.preventDefault();
    setOver(false);
    const file = event.dataTransfer?.files[0];
    if (file) props.onFile(file);
  }

  return (
    <div
      class={[
        'rounded-2xl border-2 border-dashed bg-zinc-900/50 dark:bg-zinc-900/50 px-4 py-16 text-center transition-colors',
        {
          'border-blue-500': over(),
          'border-zinc-700 dark:border-zinc-700': !over(),
        },
      ]}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={onDrop}
    >
      <Show
        when={!props.busy}
        fallback={
          <div class="flex flex-col items-center gap-3">
            <div class="size-10 animate-spin rounded-full border-2 border-zinc-700 border-t-blue-500" />
            <p class="text-zinc-400 text-sm animate-pulse">Verifying…</p>
          </div>
        }
      >
        <div class="flex flex-col items-center">
          <svg
            class="text-zinc-500 mb-4"
            width="40"
            height="40"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.5"
            aria-hidden="true"
          >
            <path d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1M12 12V3m0 0l-3 3m3-3l3 3" />
          </svg>
          <p class="text-zinc-300 text-base font-medium">Drop a file here to verify</p>
          <p class="text-zinc-500 text-sm mt-1">or select one from your device</p>
          <button
            type="button"
            disabled={props.busy}
            onClick={() => input.click()}
            class="mt-6 cursor-pointer rounded-lg bg-blue-600 hover:bg-blue-500 text-white px-5 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 disabled:cursor-progress disabled:opacity-60 transition-colors"
          >
            Choose a file
          </button>
          <p class="text-xs text-zinc-600 mt-3">Image, video, audio, PDF or text · max 64 MB</p>
        </div>
      </Show>
      <input
        ref={input}
        type="file"
        hidden
        onChange={(e) => {
          const file = e.currentTarget.files?.[0];
          if (file) props.onFile(file);
          e.currentTarget.value = '';
        }}
      />
    </div>
  );
}
