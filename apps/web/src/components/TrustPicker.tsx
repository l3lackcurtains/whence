import { createEffect, createSignal, Show } from 'solid-js';
import { buildPolicy, checkPem, MAX_TRUST_BYTES } from '../trust';
import { TRUST_SOURCE } from '../trust-source';

/** Chooses which trust anchors a result is judged against; reports the policy as JSON or null. */
export function TrustPicker(props: { onChange: (policy: string | null) => void }) {
  const [official, setOfficial] = createSignal(true);
  const [custom, setCustom] = createSignal<{ pem: string; label: string } | null>(null);
  const [error, setError] = createSignal<string | null>(null);

  createEffect(
    () => buildPolicy(official(), custom()?.pem ?? null),
    (policy) => { props.onChange(policy); },
  );

  async function choose(file: File | undefined) {
    setError(null);
    setCustom(null);
    try {
      if (file) {
        if (file.size > MAX_TRUST_BYTES) throw new Error('The trust list is larger than 2 MB.');
        const pem = await file.text();
        const count = checkPem(pem);
        setCustom({ pem, label: `${count} certificate${count === 1 ? '' : 's'} from ${file.name}` });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <details class="mb-4 rounded-lg border border-stone-300 px-4 py-2 text-sm dark:border-stone-700">
      <summary class="cursor-pointer font-medium">Trust list</summary>
      <label class="mt-2 flex items-center gap-2">
        <input
          type="checkbox"
          checked={official()}
          onChange={(e) => {
            setOfficial(e.currentTarget.checked);
          }}
        />
        Official C2PA trust lists (snapshot bundled with this build)
      </label>
      <Show when={official()}>
        <p class="mt-1 ml-6 text-xs text-stone-500 dark:text-stone-500">
          Snapshot:{' '}
          {new Date(TRUST_SOURCE.committed).toLocaleDateString('en-GB', {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
          })}{' '}
          ·{' '}
          <a
            href={`https://github.com/c2pa-org/conformance-public/commit/${TRUST_SOURCE.commit}`}
            target="_blank"
            rel="noopener noreferrer"
            class="underline"
          >
            {TRUST_SOURCE.commit.slice(0, 7)}
          </a>
        </p>
      </Show>
      <p class="mt-2 text-stone-600 dark:text-stone-400">
        Add your own PEM file of certificate authorities to also trust. It stays on this device.
      </p>
      <input
        type="file"
        accept=".pem,.crt,.cer,text/plain"
        aria-label="Trust list PEM file"
        class="mt-2 block w-full text-sm"
        onChange={(e) => void choose(e.currentTarget.files?.[0])}
      />
      <Show when={custom()}>
        <p class="mt-2">Also trusting {custom()!.label}.</p>
      </Show>
      <Show when={error()}>
        <p class="mt-2 text-red-700 dark:text-red-400" role="alert">
          {error()}
        </p>
      </Show>
    </details>
  );
}
