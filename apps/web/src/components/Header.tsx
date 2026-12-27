import { Logo } from './Logo';

export type Page = 'verify' | 'guide';

const navClass =
  'cursor-pointer rounded-md px-3 py-1.5 font-medium text-zinc-500 transition-colors hover:text-zinc-200 aria-[current=page]:bg-zinc-800 aria-[current=page]:text-white';

export function Header(props: { page: Page; onNavigate: (page: Page) => void }) {
  return (
    <header class="sticky top-0 z-20 border-b border-zinc-800 bg-zinc-950/80 backdrop-blur">
      <div class="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
        <a href="/" class="flex items-center gap-2 font-semibold tracking-tight text-zinc-100">
          <Logo class="size-7" />
          whence
        </a>
        <nav class="flex items-center gap-5 text-sm">
          <div class="flex items-center gap-1">
            <button
              type="button"
              aria-current={props.page === 'verify' ? 'page' : undefined}
              onClick={() => props.onNavigate('verify')}
              class={navClass}
            >
              Verify
            </button>
            <button
              type="button"
              aria-current={props.page === 'guide' ? 'page' : undefined}
              onClick={() => props.onNavigate('guide')}
              class={navClass}
            >
              Guide
            </button>
          </div>
          <span class="hidden items-center gap-1.5 text-xs text-zinc-500 lg:flex">
            <span class="size-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
            Runs locally — nothing uploaded
          </span>
          <a
            href="https://github.com/l3lackcurtains/whence"
            target="_blank"
            rel="noreferrer"
            class="flex items-center gap-1.5 text-zinc-400 transition-colors hover:text-zinc-100"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M12 .5A11.5 11.5 0 0 0 .5 12c0 5.1 3.3 9.4 7.9 11 .6.1.8-.3.8-.6v-2c-3.2.7-3.9-1.4-3.9-1.4-.5-1.3-1.3-1.7-1.3-1.7-1.1-.7.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1 1.8 2.8 1.3 3.4 1 .1-.8.4-1.3.8-1.6-2.6-.3-5.3-1.3-5.3-5.8 0-1.3.5-2.3 1.2-3.1-.1-.3-.5-1.5.1-3.2 0 0 1-.3 3.3 1.2a11 11 0 0 1 6 0c2.3-1.5 3.3-1.2 3.3-1.2.6 1.7.2 2.9.1 3.2.8.8 1.2 1.8 1.2 3.1 0 4.5-2.7 5.5-5.3 5.8.4.4.8 1.1.8 2.2v3.3c0 .3.2.7.8.6a11.5 11.5 0 0 0 7.9-11A11.5 11.5 0 0 0 12 .5Z" />
            </svg>
            <span class="hidden md:inline">GitHub</span>
          </a>
        </nav>
      </div>
    </header>
  );
}
