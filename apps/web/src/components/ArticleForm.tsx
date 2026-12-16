import { createSignal } from 'solid-js';

export interface ArticleInput {
  htmlName: string;
  html: string;
  manifest: ArrayBuffer;
  url: string | null;
}

const field =
  'mt-1 block w-full rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent';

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
      class="space-y-4 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5"
      onSubmit={(e) => void submit(e)}
    >
      <p class="text-zinc-500 text-sm">
        Check that an article's text is what a signer signed. Choose the page's HTML (a saved page, or
        its source) and its detached <code class="text-zinc-400 font-mono">.c2pa</code> manifest.
      </p>
      <label class="block text-sm font-medium text-zinc-300">
        Page HTML
        <input
          type="file"
          accept=".html,.htm,text/html"
          class={field}
          onChange={(e) => setHtmlFile(e.currentTarget.files?.[0] ?? null)}
        />
      </label>
      <label class="block text-sm font-medium text-zinc-300">
        Manifest (.c2pa)
        <input
          type="file"
          accept=".c2pa,application/c2pa"
          class={field}
          onChange={(e) => setManifestFile(e.currentTarget.files?.[0] ?? null)}
        />
      </label>
      <label class="block text-sm font-medium text-zinc-300">
        Page URL <span class="font-normal text-zinc-500">(optional)</span>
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
        class="cursor-pointer rounded-lg bg-blue-600 hover:bg-blue-500 text-white px-5 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 disabled:cursor-not-allowed disabled:opacity-60 transition-colors"
      >
        {props.busy ? 'Verifying…' : 'Verify article'}
      </button>
    </form>
  );
}
