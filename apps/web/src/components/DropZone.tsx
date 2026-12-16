import { createSignal } from 'solid-js';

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
        'rounded-xl border-2 border-dashed bg-white px-4 py-8 text-center dark:bg-stone-900',
        {
          'border-sky-500': over(),
          'border-stone-300 dark:border-stone-700': !over(),
        },
      ]}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={onDrop}
    >
      <p class="mb-4 text-stone-600 dark:text-stone-400">
        {props.busy ? 'Verifying…' : 'Drop an image, video, audio, PDF or text file here'}
      </p>
      <button
        type="button"
        disabled={props.busy}
        onClick={() => input.click()}
        class="cursor-pointer rounded-lg border border-stone-300 bg-white px-4 py-2 hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 disabled:cursor-progress disabled:opacity-60 dark:border-stone-700 dark:bg-stone-900 dark:hover:bg-stone-800"
      >
        Choose a file
      </button>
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
