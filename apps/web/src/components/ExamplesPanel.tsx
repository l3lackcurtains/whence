import { Collapsible } from '@kobalte/core/collapsible';
import { Tabs } from '@kobalte/core/tabs';
import { Tooltip } from '@kobalte/core/tooltip';
import { createSignal, For } from 'solid-js';
import { LABELS } from '../labels';
import type { TrustState } from '../report';

interface ExampleFile {
  kind: 'file';
  label: string;
  state: TrustState;
  description: string;
  path: string;
}

interface ExampleArticle {
  kind: 'article';
  label: string;
  state: TrustState;
  description: string;
  html: string;
  manifest: string;
  url: string | null;
}

type Example = ExampleFile | ExampleArticle;

interface Category {
  value: string;
  title: string;
  examples: Example[];
}

const CATEGORIES: Category[] = [
  {
    value: 'media',
    title: 'Media',
    examples: [
      {
        kind: 'file',
        label: 'Unsigned photo',
        state: 'unsigned',
        description: 'A JPEG with no C2PA manifest — the common case for most images online.',
        path: '/examples/unsigned-photo.jpg',
      },
      {
        kind: 'file',
        label: 'Signed photo',
        state: 'verified-untrusted',
        description:
          'Carries a valid C2PA manifest, signed by a certificate not on any trust list.',
        path: '/examples/signed-photo.jpg',
      },
    ],
  },
  {
    value: 'text',
    title: 'Text',
    examples: [
      {
        kind: 'file',
        label: 'Signed text',
        state: 'verified-untrusted',
        description: 'Plain text with a C2PA 2.4 manifest hidden in invisible variation selectors.',
        path: '/examples/signed-text.txt',
      },
      {
        kind: 'file',
        label: 'Signed Markdown',
        state: 'verified-untrusted',
        description: 'A Markdown document signed via a C2PA comment block.',
        path: '/examples/signed-doc.md',
      },
      {
        kind: 'file',
        label: 'Unsigned text',
        state: 'unsigned',
        description: 'Plain text with no manifest attached at all.',
        path: '/examples/unsigned-text.txt',
      },
    ],
  },
  {
    value: 'article',
    title: 'Web articles',
    examples: [
      {
        kind: 'article',
        label: 'Signed web article',
        state: 'verified-untrusted',
        description:
          "An HTML page plus its detached .c2pa manifest — verifies the article text against the page and its URL.",
        html: '/examples/article.html',
        manifest: '/examples/article.c2pa',
        url: 'https://example.org/2026/budget',
      },
      {
        kind: 'article',
        label: 'Tampered web article',
        state: 'tampered',
        description: "Same manifest as above, but the article text was edited after it was signed.",
        html: '/examples/article-tampered.html',
        manifest: '/examples/article.c2pa',
        url: null,
      },
    ],
  },
];

const tabTriggerClass =
  'relative z-10 flex-1 cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-zinc-500 transition-colors data-[selected]:text-white hover:text-zinc-300';

export function ExamplesPanel(props: {
  busy: boolean;
  onTryFile: (path: string) => void;
  onTryArticle: (htmlPath: string, manifestPath: string, url: string | null) => void;
}) {
  const [category, setCategory] = createSignal(CATEGORIES[0].value);

  return (
    <Collapsible defaultOpen class="rounded-2xl border border-zinc-800 bg-zinc-900/50">
      <Collapsible.Trigger class="flex w-full cursor-pointer items-center justify-between px-5 py-4 text-sm font-medium text-zinc-200 hover:text-white transition-colors">
        What is whence, and how do I use it?
        <span
          class="text-zinc-500 transition-transform duration-200 data-[expanded]:rotate-90"
          aria-hidden="true"
        >
          ›
        </span>
      </Collapsible.Trigger>
      <Collapsible.Content class="border-t border-zinc-800 px-5 py-4 space-y-4 text-sm text-zinc-400">
        <p>
          <strong class="text-zinc-200">whence checks where a file came from</strong> — who signed
          it, when, and whether it changed since. It reads the{' '}
          <a
            class="text-blue-400 underline hover:text-blue-300"
            href="https://c2pa.org"
            target="_blank"
            rel="noreferrer"
          >
            C2PA
          </a>{' '}
          provenance standard used by cameras, editors and AI tools, and never claims content is
          &ldquo;true&rdquo; or &ldquo;fake&rdquo; — only what it can prove about the signature.
        </p>
        <p>
          <strong class="text-zinc-200">Use it to check:</strong> a press photo before
          republishing it, whether an AI-generated image discloses that, or whether an article's
          text still matches what its byline actually signed. Everything above runs locally in
          your browser, in a worker — files are verified on your machine and never uploaded.
        </p>
        <div>
          <p class="mb-2 font-medium text-zinc-300">Try an example — no files of your own needed:</p>
          <Tabs value={category()} onChange={setCategory}>
            <Tabs.List class="relative flex gap-1 rounded-xl bg-zinc-950 p-1">
              <For each={CATEGORIES}>
                {(cat) => (
                  <Tabs.Trigger value={cat.value} class={tabTriggerClass}>
                    {cat.title}
                  </Tabs.Trigger>
                )}
              </For>
              <Tabs.Indicator class="absolute inset-y-1 rounded-lg bg-zinc-800 transition-all duration-200" />
            </Tabs.List>
            <For each={CATEGORIES}>
              {(cat) => (
                <Tabs.Content value={cat.value} class="mt-3 grid gap-2 sm:grid-cols-2">
                  <For each={cat.examples}>
                    {(ex) => {
                      const label = () => LABELS[ex.state];
                      return (
                        <div class="rounded-lg border border-zinc-800 bg-zinc-950 p-3">
                          <div class="flex items-center justify-between gap-2">
                            <span class="font-medium text-zinc-200">{ex.label}</span>
                            <Tooltip openDelay={150}>
                              <Tooltip.Trigger class="shrink-0 rounded-full bg-zinc-800 px-2 py-0.5 text-xs text-zinc-400 cursor-help">
                                {label().title}
                              </Tooltip.Trigger>
                              <Tooltip.Portal>
                                <Tooltip.Content class="max-w-64 rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 text-xs text-zinc-300 shadow-lg">
                                  {label().summary}
                                </Tooltip.Content>
                              </Tooltip.Portal>
                            </Tooltip>
                          </div>
                          <p class="mt-1 text-xs text-zinc-500">{ex.description}</p>
                          <div class="mt-2 flex flex-wrap gap-3">
                            <button
                              type="button"
                              disabled={props.busy}
                              onClick={() =>
                                ex.kind === 'file'
                                  ? props.onTryFile(ex.path)
                                  : props.onTryArticle(ex.html, ex.manifest, ex.url)
                              }
                              class="cursor-pointer text-xs font-medium text-blue-400 hover:text-blue-300 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              Try it
                            </button>
                            <a
                              href={ex.kind === 'file' ? ex.path : ex.html}
                              download
                              class="text-xs font-medium text-zinc-500 hover:text-zinc-300"
                            >
                              Download
                            </a>
                            {ex.kind === 'article' && (
                              <a
                                href={ex.manifest}
                                download
                                class="text-xs font-medium text-zinc-500 hover:text-zinc-300"
                              >
                                Download manifest
                              </a>
                            )}
                          </div>
                        </div>
                      );
                    }}
                  </For>
                </Tabs.Content>
              )}
            </For>
          </Tabs>
        </div>
      </Collapsible.Content>
    </Collapsible>
  );
}
