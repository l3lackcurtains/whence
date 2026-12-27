import { Checkbox } from '@kobalte/core/checkbox';
import { Collapsible } from '@kobalte/core/collapsible';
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
    <Collapsible forceMount class="mb-4 rounded-lg border border-zinc-800 text-sm">
      <Collapsible.Trigger class="flex w-full cursor-pointer items-center justify-between px-4 py-2.5 font-medium text-zinc-300 hover:text-zinc-100 transition-colors">
        Trust list
        <span
          class="text-zinc-500 transition-transform duration-200 data-[expanded]:rotate-90"
          aria-hidden="true"
        >
          ›
        </span>
      </Collapsible.Trigger>
      <Collapsible.Content class="px-4 pb-3 data-[closed]:hidden">
        <Checkbox
          checked={official()}
          onChange={setOfficial}
          class="mt-1 flex items-center gap-2 text-zinc-300"
        >
          <Checkbox.Input />
          <Checkbox.Control class="flex size-4 flex-none items-center justify-center rounded border border-zinc-600 data-[checked]:border-blue-500 data-[checked]:bg-blue-600 transition-colors">
            <Checkbox.Indicator class="text-[10px] leading-none text-white">✓</Checkbox.Indicator>
          </Checkbox.Control>
          <Checkbox.Label class="cursor-pointer">
            Official C2PA trust lists (snapshot bundled with this build)
          </Checkbox.Label>
        </Checkbox>
        <Show when={official()}>
          <p class="mt-1 ml-6 text-xs text-zinc-500">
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
              class="underline text-zinc-400 hover:text-zinc-200"
            >
              {TRUST_SOURCE.commit.slice(0, 7)}
            </a>
          </p>
        </Show>
        <p class="mt-2 text-zinc-400">
          Add your own PEM file of certificate authorities to also trust. It stays on this device.
        </p>
        <input
          type="file"
          accept=".pem,.crt,.cer,text/plain"
          aria-label="Trust list PEM file"
          class="mt-2 block w-full text-sm text-zinc-400"
          onChange={(e) => void choose(e.currentTarget.files?.[0])}
        />
        <Show when={custom()}>
          <p class="mt-2 text-zinc-400">Also trusting {custom()!.label}.</p>
        </Show>
        <Show when={error()}>
          <p class="mt-2 text-rose-400" role="alert">
            {error()}
          </p>
        </Show>
      </Collapsible.Content>
    </Collapsible>
  );
}
