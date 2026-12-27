import { createSignal, For, Show } from 'solid-js';
import { LABELS } from '../labels';
import type { VerificationReport } from '../report';
import { encodeReport } from '../share';

const VERDICT_STYLES: Record<string, { outer: string; banner: string }> = {
  'verified-trusted': {
    outer: 'border-emerald-500/25',
    banner: 'bg-emerald-500/10',
  },
  'verified-untrusted': {
    outer: 'border-amber-500/25',
    banner: 'bg-amber-500/10',
  },
  unsigned: {
    outer: 'border-zinc-700',
    banner: 'bg-zinc-800',
  },
  invalid: {
    outer: 'border-rose-500/25',
    banner: 'bg-rose-500/10',
  },
  tampered: {
    outer: 'border-rose-500/25',
    banner: 'bg-rose-500/10',
  },
};

const actionButton =
  'cursor-pointer text-zinc-400 hover:text-zinc-100 text-sm border border-zinc-700 px-3 py-1.5 rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500';

/**
 * `shared` marks a report opened from a link: nobody checked a file here, so the verdict is shown
 * as a claim, in neutral colours, under a banner.
 */
export function ReportView(props: { name: string; report: VerificationReport; shared?: boolean }) {
  const label = () => LABELS[props.report.state];
  const [copied, setCopied] = createSignal<'idle' | 'done' | 'failed'>('idle');

  async function copyLink() {
    try {
      const hash = await encodeReport(props.name, props.report);
      const url = new URL(location.href);
      url.hash = hash;
      await navigator.clipboard.writeText(url.toString());
      setCopied('done');
    } catch {
      setCopied('failed');
    }
  }

  function download() {
    const blob = new Blob([JSON.stringify(props.report, null, 2)], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `${props.name}.whence-report.json`;
    link.click();
    URL.revokeObjectURL(link.href);
  }

  const verdictStyle = () => VERDICT_STYLES[props.report.state] ?? VERDICT_STYLES['unsigned'];

  return (
    <section
      class={['mt-6 rounded-2xl border overflow-hidden', verdictStyle().outer]}
      aria-live="polite"
    >
      <Show when={props.shared}>
        <p
          class="border-l-4 border-amber-500 bg-amber-500/5 px-4 py-2.5 text-sm text-zinc-300"
          role="note"
        >
          This report was opened from a link. Nothing was checked here, and anyone can make such a
          link. To verify, open the original file yourself.
        </p>
      </Show>

      {/* Verdict banner */}
      <div class={['px-6 py-5 flex items-start gap-4', verdictStyle().banner]}>
        <span
          class={[
            'grid size-12 flex-none place-items-center rounded-full font-bold text-white text-lg',
            props.shared ? 'bg-zinc-600' : label().badge,
          ]}
          aria-hidden="true"
        >
          {label().icon}
        </span>
        <div>
          <h2 class="text-xl font-semibold text-zinc-100">
            {props.shared ? 'Shared report: ' : ''}
            {label().title}
          </h2>
          <p class="mt-1 text-zinc-400 text-sm">{label().summary}</p>
        </div>
      </div>

      {/* Data section */}
      <div class="px-6 py-4 border-t border-zinc-800 dark:border-zinc-800">
        <Show when={props.report.state === 'tampered' || props.report.state === 'invalid'}>
          <p
            class="mb-4 border-l-4 border-rose-500 bg-rose-500/5 px-3 py-2 text-sm text-zinc-300 rounded-r-lg"
            role="note"
          >
            The details below are claims made by the file's own manifest. They cannot be relied on.
          </p>
        </Show>

        <dl class="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2">
          <dt class="text-zinc-500 text-sm">File</dt>
          <dd class="text-zinc-100 text-sm break-all">{props.name}</dd>
          <Show when={props.report.signer}>
            <dt class="text-zinc-500 text-sm">Signer</dt>
            <dd class="text-zinc-100 text-sm break-all">
              {props.report.signer!.name ?? 'Unknown'}
              <Show when={props.report.signer!.key_id}>
                <span class="text-zinc-500">
                  {' '}
                  · certificate serial {props.report.signer!.key_id}
                </span>
              </Show>
            </dd>
          </Show>
          <Show when={props.report.timestamp}>
            <dt class="text-zinc-500 text-sm">Signed</dt>
            <dd class="text-zinc-100 text-sm break-all">
              {props.report.timestamp!.value}
              <span class="text-zinc-500">
                {' '}
                · timestamp authority {props.report.timestamp!.tsa_trusted ? 'trusted' : 'not trusted'}
              </span>
            </dd>
          </Show>
        </dl>

        <Show when={props.report.edit_chain.length > 0}>
          <h3 class="mt-5 mb-2 text-sm font-semibold text-zinc-300">Edit history</h3>
          <ol class="list-decimal pl-5 space-y-1">
            <For each={props.report.edit_chain}>
              {(edit) => (
                <li class="text-sm text-zinc-400">
                  <code class="font-mono text-xs text-zinc-300">{edit.action}</code>
                  <Show when={edit.tool}><span class="text-zinc-500"> with {edit.tool}</span></Show>
                  <Show when={edit.actor}><span class="text-zinc-500"> by {edit.actor}</span></Show>
                  <Show when={edit.time}><span class="text-zinc-600"> · {edit.time}</span></Show>
                </li>
              )}
            </For>
          </ol>
        </Show>

        <Show when={props.report.issues.length > 0}>
          <h3 class="mt-5 mb-2 text-sm font-semibold text-zinc-300">Checks</h3>
          <ul class="space-y-1">
            <For each={props.report.issues}>
              {(issue) => (
                <li class="flex items-start gap-2 py-1 break-words">
                  <span
                    class={[
                      'mt-1 size-1.5 rounded-full flex-none',
                      {
                        'bg-rose-500': issue.severity === 'error',
                        'bg-amber-500': issue.severity === 'warning',
                        'bg-zinc-500': issue.severity !== 'error' && issue.severity !== 'warning',
                      },
                    ]}
                    aria-hidden="true"
                  />
                  <code
                    class={[
                      'font-mono text-xs',
                      {
                        'text-rose-400': issue.severity === 'error',
                        'text-amber-400': issue.severity === 'warning',
                        'text-zinc-500': issue.severity !== 'error' && issue.severity !== 'warning',
                      },
                    ]}
                  >
                    {issue.code}
                  </code>
                  <Show when={issue.message}>
                    <span class="text-zinc-400 text-xs">{issue.message}</span>
                  </Show>
                </li>
              )}
            </For>
          </ul>
        </Show>

        <div class="mt-5 flex flex-wrap items-center gap-3">
          <button type="button" onClick={download} class={actionButton}>
            Download report (JSON)
          </button>
          <Show when={!props.shared}>
            <button type="button" onClick={() => void copyLink()} class={actionButton}>
              Copy link to report
            </button>
            <span role="status" class="text-sm text-zinc-500">
              {copied() === 'done' && 'Link copied. It holds the verdict, not the file.'}
              {copied() === 'failed' && 'Could not copy the link.'}
            </span>
          </Show>
        </div>

        <details class="mt-4">
          <summary class="cursor-pointer text-sm text-zinc-500 hover:text-zinc-300 transition-colors">
            Raw manifest data
          </summary>
          <pre class="mt-2 max-h-88 overflow-auto rounded-lg bg-zinc-950 p-3 text-xs text-zinc-400 border border-zinc-800">
            {props.report.raw != null
              ? JSON.stringify(props.report.raw, null, 2)
              : 'No manifest data — this file has no attached C2PA manifest.'}
          </pre>
        </details>
      </div>
    </section>
  );
}
