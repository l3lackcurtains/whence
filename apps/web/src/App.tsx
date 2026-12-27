import { Tabs } from '@kobalte/core/tabs';
import { createSignal, Show } from 'solid-js';
import { Verifier } from './bridge';
import { ArticleForm, type ArticleInput } from './components/ArticleForm';
import { DropZone } from './components/DropZone';
import { ExamplesPanel } from './components/ExamplesPanel';
import { Header, type Page } from './components/Header';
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
  const [page, setPage] = createSignal<Page>('verify');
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

  async function tryExampleFile(path: string) {
    setPage('verify');
    setMode('file');
    const res = await fetch(path);
    const blob = await res.blob();
    await checkFile(new File([blob], path.split('/').pop()!, { type: blob.type }));
  }

  async function tryExampleArticle(htmlPath: string, manifestPath: string, url: string | null) {
    setPage('verify');
    setMode('article');
    const [htmlRes, manifestRes] = await Promise.all([fetch(htmlPath), fetch(manifestPath)]);
    await checkArticle({
      htmlName: htmlPath.split('/').pop()!,
      html: await htmlRes.text(),
      manifest: await manifestRes.arrayBuffer(),
      url,
    });
  }

  function openHistoryEntry(entry: { name: string; report: VerificationReport }) {
    setError(null);
    setResult({ name: entry.name, report: entry.report });
  }

  const triggerClass =
    'relative z-10 flex-1 cursor-pointer rounded-lg px-4 py-2 text-sm font-medium text-zinc-500 transition-colors data-[selected]:text-white hover:text-zinc-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500';

  return (
    <div class="min-h-screen bg-zinc-950 text-zinc-100">
      <Header page={page()} onNavigate={setPage} />

      <Show when={page() === 'verify'}>
        <main class="mx-auto max-w-6xl px-6 py-12">
          <div class="max-w-2xl">
            <h1 class="text-3xl font-bold tracking-tight sm:text-4xl">
              Know where it came from.
            </h1>
            <p class="mt-3 text-zinc-400">
              whence checks a file or web article against the{' '}
              <a
                class="text-blue-400 underline hover:text-blue-300"
                href="https://c2pa.org"
                target="_blank"
                rel="noreferrer"
              >
                C2PA
              </a>{' '}
              provenance standard — who signed it, when, and whether it changed since. Everything
              runs locally in your browser; nothing is uploaded.{' '}
              <button
                type="button"
                onClick={() => setPage('guide')}
                class="cursor-pointer text-blue-400 underline hover:text-blue-300"
              >
                New here? See the guide and try an example.
              </button>
            </p>
          </div>

          <div class="mt-8 grid gap-10 lg:grid-cols-[1fr_320px] lg:items-start">
            <div class="min-w-0">
              <div class="rounded-2xl border border-blue-500/30 bg-zinc-900/60 p-5 shadow-[0_0_0_1px_rgba(59,130,246,0.08)] sm:p-6">
                <Tabs
                  value={mode()}
                  onChange={(value: string) => {
                    setMode(value as Mode);
                    setResult(null);
                    setError(null);
                  }}
                >
                  <Tabs.List class="relative mb-4 flex gap-1 rounded-xl bg-zinc-900 p-1">
                    <Tabs.Trigger value="file" class={triggerClass}>
                      File
                    </Tabs.Trigger>
                    <Tabs.Trigger value="article" class={triggerClass}>
                      Web article
                    </Tabs.Trigger>
                    <Tabs.Indicator class="absolute inset-y-1 rounded-lg bg-zinc-700 transition-all duration-200" />
                  </Tabs.List>
                  <Tabs.Content value="file">
                    <DropZone busy={busy()} onFile={(file) => void checkFile(file)} />
                  </Tabs.Content>
                  <Tabs.Content value="article">
                    <ArticleForm busy={busy()} onSubmit={(input) => void checkArticle(input)} />
                  </Tabs.Content>
                </Tabs>
              </div>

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

              <HistoryPanel onSelect={openHistoryEntry} />
            </div>

            <aside class="lg:sticky lg:top-20">
              <TrustPicker onChange={setTrust} />
            </aside>
          </div>
        </main>
      </Show>

      <Show when={page() === 'guide'}>
        <main class="mx-auto max-w-6xl px-6 py-12">
          <ExamplesPanel
            busy={busy()}
            onTryFile={(path) => void tryExampleFile(path)}
            onTryArticle={(html, manifest, url) => void tryExampleArticle(html, manifest, url)}
          />
        </main>
      </Show>

      <footer class="border-t border-zinc-800 py-8">
        <div class="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-6 text-xs text-zinc-600">
          <span>whence — open source, runs entirely on-device.</span>
          <div class="flex gap-4">
            <a
              class="hover:text-zinc-300"
              href="https://github.com/l3lackcurtains/whence"
              target="_blank"
              rel="noreferrer"
            >
              GitHub
            </a>
            <a
              class="hover:text-zinc-300"
              href="https://github.com/l3lackcurtains/whence/issues"
              target="_blank"
              rel="noreferrer"
            >
              Report an issue
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
