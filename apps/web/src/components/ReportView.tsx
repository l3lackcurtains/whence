import { createSignal, For, Show } from 'solid-js';
import { LABELS } from '../labels';
import type { VerificationReport } from '../report';
import { encodeReport } from '../share';

const button =
  'cursor-pointer rounded-lg border border-stone-300 bg-white px-4 py-2 hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 dark:border-stone-700 dark:bg-stone-900 dark:hover:bg-stone-800';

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

  return (
    <section
      class="mt-6 rounded-xl border border-stone-200 bg-white p-5 dark:border-stone-800 dark:bg-stone-900"
      aria-live="polite"
    >
      <Show when={props.shared}>
        <p
          class="mb-4 border-l-4 border-amber-600 bg-stone-50 px-3 py-2 dark:border-amber-400 dark:bg-stone-950"
          role="note"
        >
          This report was opened from a link. Nothing was checked here, and anyone can make such a
          link. To verify, open the original file yourself.
        </p>
      </Show>
      <div class="flex items-start gap-4 border-b border-stone-200 pb-4 dark:border-stone-800">
        <span
          class={[
            'grid size-9 flex-none place-items-center rounded-full font-bold text-white',
            props.shared ? 'bg-stone-500' : label().badge,
          ]}
          aria-hidden="true"
        >
          {label().icon}
        </span>
        <div>
          <h2 class="text-lg font-semibold">
            {props.shared ? 'Shared report: ' : ''}
            {label().title}
          </h2>
          <p class="mt-1 text-stone-600 dark:text-stone-400">{label().summary}</p>
        </div>
      </div>

      <Show when={props.report.state === 'tampered' || props.report.state === 'invalid'}>
        <p
          class="mt-4 border-l-4 border-red-600 bg-stone-50 px-3 py-2 dark:border-red-400 dark:bg-stone-950"
          role="note"
        >
          The details below are claims made by the file's own manifest. They cannot be relied on.
        </p>
      </Show>

      <dl class="my-4 grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1.5">
        <dt class="text-stone-600 dark:text-stone-400">File</dt>
        <dd class="break-all">{props.name}</dd>
        <Show when={props.report.signer}>
          <dt class="text-stone-600 dark:text-stone-400">Signer</dt>
          <dd class="break-all">
            {props.report.signer!.name ?? 'Unknown'}
            <Show when={props.report.signer!.key_id}>
              <small class="text-stone-600 dark:text-stone-400">
                {' '}
                · certificate serial {props.report.signer!.key_id}
              </small>
            </Show>
          </dd>
        </Show>
        <Show when={props.report.timestamp}>
          <dt class="text-stone-600 dark:text-stone-400">Signed</dt>
          <dd class="break-all">
            {props.report.timestamp!.value}
            <small class="text-stone-600 dark:text-stone-400">
              {' '}
              · timestamp authority {props.report.timestamp!.tsa_trusted ? 'trusted' : 'not trusted'}
            </small>
          </dd>
        </Show>
      </dl>

      <Show when={props.report.edit_chain.length > 0}>
        <h3 class="mt-5 mb-1.5 text-sm font-semibold">Edit history</h3>
        <ol class="list-decimal pl-5">
          <For each={props.report.edit_chain}>
            {(edit) => (
              <li>
                <strong>{edit.action}</strong>
                <Show when={edit.tool}> with {edit.tool}</Show>
                <Show when={edit.actor}> by {edit.actor}</Show>
                <Show when={edit.time}> · {edit.time}</Show>
              </li>
            )}
          </For>
        </ol>
      </Show>

      <Show when={props.report.issues.length > 0}>
        <h3 class="mt-5 mb-1.5 text-sm font-semibold">Checks</h3>
        <ul>
          <For each={props.report.issues}>
            {(issue) => (
              <li class="border-t border-stone-200 py-1 break-words dark:border-stone-800">
                <code
                  class={[
                    'font-mono text-xs',
                    {
                      'text-red-700 dark:text-red-400': issue.severity === 'error',
                      'text-amber-700 dark:text-amber-400': issue.severity === 'warning',
                    },
                  ]}
                >
                  {issue.code}
                </code>
                <Show when={issue.message}> {issue.message}</Show>
              </li>
            )}
          </For>
        </ul>
      </Show>

      <div class="mt-5 flex flex-wrap items-center gap-3">
        <button type="button" onClick={download} class={button}>
          Download report (JSON)
        </button>
        <Show when={!props.shared}>
          <button type="button" onClick={() => void copyLink()} class={button}>
            Copy link to report
          </button>
          <span role="status" class="text-sm text-stone-600 dark:text-stone-400">
            {copied() === 'done' && 'Link copied. It holds the verdict, not the file.'}
            {copied() === 'failed' && 'Could not copy the link.'}
          </span>
        </Show>
      </div>
      <details class="mt-4">
        <summary class="cursor-pointer text-stone-600 dark:text-stone-400">
          Raw manifest data
        </summary>
        <pre class="mt-2 max-h-88 overflow-auto rounded-lg bg-stone-50 p-3 text-xs dark:bg-stone-950">
          {JSON.stringify(props.report.raw ?? null, null, 2)}
        </pre>
      </details>
    </section>
  );
}
