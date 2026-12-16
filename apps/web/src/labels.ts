import type { TrustState } from './report';

export interface StateLabel {
  /** Short headline. */
  title: string;
  /** What the state does and does not mean. */
  summary: string;
  /** Shown beside the colour, so the state never depends on colour alone. */
  icon: string;
  /** Tailwind classes for the icon badge. */
  badge: string;
}

export const LABELS: Record<TrustState, StateLabel> = {
  'verified-trusted': {
    title: 'Verified',
    summary: 'The signature is valid, the content is unchanged, and the signer is on a trust list.',
    icon: '✓',
    badge: 'bg-emerald-700 dark:bg-emerald-500 dark:text-emerald-950',
  },
  'verified-untrusted': {
    title: 'Signed, signer not recognised',
    summary:
      'The signature is valid and the content is unchanged since signing. The signer is not on a trust list, so this does not show who they are.',
    icon: '!',
    badge: 'bg-amber-700 dark:bg-amber-400 dark:text-amber-950',
  },
  unsigned: {
    title: 'No provenance found',
    summary:
      'Nothing is attached to this file. Manifests are often removed when content is shared, so this does not mean it is fake.',
    icon: '?',
    badge: 'bg-slate-600 dark:bg-slate-400 dark:text-slate-950',
  },
  invalid: {
    title: 'Provenance invalid',
    summary:
      'A manifest is present but could not be read, or its certificate or timestamp is not valid.',
    icon: '✕',
    badge: 'bg-red-700 dark:bg-red-400 dark:text-red-950',
  },
  tampered: {
    title: 'Changed after signing',
    summary: 'The content or the signed claim does not match its signature. Do not trust it.',
    icon: '✕',
    badge: 'bg-red-700 dark:bg-red-400 dark:text-red-950',
  },
};
