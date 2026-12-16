import { createSignal } from 'solid-js';

export interface ArticleInput {
  htmlName: string;
  html: string;
  manifest: ArrayBuffer;
  url: string | null;
}

const field =
  'mt-1 block w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm dark:border-stone-700 dark:bg-stone-900';

export function ArticleForm(props: { busy: boolean; onSubmit: (input: ArticleInput) => void }) {
  const [htmlFile, setHtmlFile] = createSignal<File | null>(null);
  const [manifestFile, setManifestFile] = createSignal<File | null>(null);
  const [url, setUrl] = createSignal('');

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    const html = htmlFile();
    const manifest = manifestFile();
    if (!html || !manifest) return;
    props.onSubmit({
      htmlName: html.name,
      html: await html.text(),
      manifest: await manifest.arrayBuffer(),
      url: url().trim() || null,
    });
  }

  return (
    <form
      class="space-y-4 rounded-xl border border-stone-300 bg-white p-5 dark:border-stone-700 dark:bg-stone-900"
      onSubmit={(e) => void submit(e)}
    >
      <p class="text-stone-600 dark:text-stone-400">
        Check that an article's text is what a signer signed. Choose the page's HTML (a saved page, or
        its source) and its detached <code>.c2pa</code> manifest.
      </p>
      <label class="block text-sm font-medium">
        Page HTML
        <input
          type="file"
          accept=".html,.htm,text/html"
          class={field}
          onChange={(e) => setHtmlFile(e.currentTarget.files?.[0] ?? null)}
        />
      </label>
      <label class="block text-sm font-medium">
        Manifest (.c2pa)
        <input
          type="file"
          accept=".c2pa,application/c2pa"
          class={field}
          onChange={(e) => setManifestFile(e.currentTarget.files?.[0] ?? null)}
        />
      </label>
      <label class="block text-sm font-medium">
        Page URL <span class="font-normal text-stone-600 dark:text-stone-400">(optional)</span>
        <input
          type="url"
          placeholder="https://example.org/article"
          class={field}
          value={url()}
          onInput={(e) => setUrl(e.currentTarget.value)}
        />
      </label>
      <button
        type="submit"
        disabled={props.busy || !htmlFile() || !manifestFile()}
        class="cursor-pointer rounded-lg border border-stone-300 bg-white px-4 py-2 hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 disabled:cursor-not-allowed disabled:opacity-60 dark:border-stone-700 dark:bg-stone-900 dark:hover:bg-stone-800"
      >
        {props.busy ? 'Verifying…' : 'Verify article'}
      </button>
    </form>
  );
}
