import { createSignal, Show } from 'solid-js';
import { Verifier } from './bridge';
import { ArticleForm, type ArticleInput } from './components/ArticleForm';
import { DropZone } from './components/DropZone';
import { TrustPicker } from './components/TrustPicker';
import { ReportView } from './components/ReportView';
import { HistoryPanel } from './components/HistoryPanel';
import { MAX_BYTES, MAX_HTML_BYTES, MAX_MANIFEST_BYTES, mimeFor } from './mime';
import type { VerificationReport } from './report';
import { decodeReport, isShareHash } from './share';
import { addHistory } from './history';
import './App.css';

const verifier = new Verifier();

type Result = { name: string; report: VerificationReport; shared?: boolean };
type Mode = 'file' | 'article';

export function App() {
  const [mode, setMode] = createSignal<Mode>('file');
  const [result, setResult] = createSignal<Result | null>(null);
  const [error, setError] = createSignal<string | null>(null);
  const [busy, setBusy] = createSignal(false);
  const [trust, setTrust] = createSignal<string | null>(null);

  // A report link is decoded once, when the page opens.
  if (isShareHash(location.hash)) {
    decodeReport(location.hash).then(
      (shared) => setResult({ ...shared, shared: true }),
      () => setError('This report link is damaged or not from this version of Whence.'),
    );
  }

  async function run(name: string, work: () => Promise<VerificationReport>) {
    setError(null);
    setResult(null);
    setBusy(true);
    try {
      const report = await work();
      setResult({ name, report });
      addHistory({
        timestamp: Date.now(),
        name,
        state: report.state,
        kind: report.kind,
        report,
      }).catch(() => { /* non-critical */ });
    } catch (err) {
      // A failure to verify is never shown as a verdict about the content.
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function checkFile(file: File) {
    const mime = mimeFor(file.name, file.type);
    if (!mime) return setError(`Unsupported file type: ${file.name}`);
    if (file.size > MAX_BYTES) return setError('File is larger than 64 MB.');
    await run(file.name, async () => verifier.verify(await file.arrayBuffer(), mime, trust()));
  }

  async function checkArticle(input: ArticleInput) {
    if (input.html.length > MAX_HTML_BYTES) return setError('The HTML is larger than 8 MB.');
    if (input.manifest.byteLength > MAX_MANIFEST_BYTES) {
      return setError('The manifest is larger than 1 MB.');
    }
    await run(input.htmlName, () => verifier.verifyArticle(input.html, input.manifest, input.url, trust()));
  }

  const tab = (value: Mode, label: string) => (
    <button
      type="button"
      role="tab"
      aria-selected={mode() === value ? 'true' : 'false'}
      onClick={() => {
        setMode(value);
        setResult(null);
        setError(null);
      }}
      class={[
        'cursor-pointer rounded-lg px-4 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600',
        {
          'bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900': mode() === value,
          'text-stone-600 hover:bg-stone-200 dark:text-stone-400 dark:hover:bg-stone-800':
            mode() !== value,
        },
      ]}
    >
      {label}
    </button>
  );

  return (
    <div class="min-h-screen bg-stone-50 text-stone-900 dark:bg-stone-950 dark:text-stone-100">
      <main class="mx-auto max-w-2xl px-4 pt-8 pb-16">
        <header class="mb-6">
          <h1 class="text-2xl font-semibold tracking-tight">whence</h1>
          <p class="mt-1 text-stone-600 dark:text-stone-400">
            Check where content came from before you trust it. Everything is verified in your
            browser and nothing is uploaded.
          </p>
        </header>

        <TrustPicker onChange={setTrust} />

        <div role="tablist" class="mb-4 flex gap-2">
          {tab('file', 'File')}
          {tab('article', 'Web article')}
        </div>

        <Show
          when={mode() === 'file'}
          fallback={<ArticleForm busy={busy()} onSubmit={(input) => void checkArticle(input)} />}
        >
          <DropZone busy={busy()} onFile={(file) => void checkFile(file)} />
        </Show>

        <Show when={error()}>
          <p class="mt-4 text-red-700 dark:text-red-400" role="alert">
            Could not verify: {error()}
          </p>
        </Show>

        <Show when={result()}>
          <ReportView
            name={result()!.name}
            report={result()!.report}
            shared={result()!.shared}
          />
        </Show>

        <HistoryPanel />
      </main>
    </div>
  );
}
