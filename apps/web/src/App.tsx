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
        'cursor-pointer rounded-lg px-4 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 transition-colors',
        {
          'bg-zinc-700 text-white': mode() === value,
          'text-zinc-500 hover:text-zinc-300': mode() !== value,
        },
      ]}
    >
      {label}
    </button>
  );

  return (
    <div class="min-h-screen bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100">
      <main class="mx-auto max-w-xl px-4 pt-16 pb-20">
        <header class="mb-10 text-center">
          <h1 class="text-4xl font-bold tracking-tight">whence</h1>
          <p class="mt-2 text-zinc-500 text-sm">
            Check where content came from before you trust it. Everything runs in your browser — nothing is uploaded.
          </p>
        </header>

        <TrustPicker onChange={setTrust} />

        <div role="tablist" class="mb-4 flex gap-1 bg-zinc-900 dark:bg-zinc-900 rounded-xl p-1">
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
          <p class="mt-4 text-rose-400" role="alert">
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
