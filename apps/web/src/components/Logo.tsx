/** The whence mark: a single-stroke W. */
export function Logo(props: { class?: string }) {
  return (
    <svg viewBox="0 0 80 96" class={props.class} aria-hidden="true">
      <path
        d="M8 20 L27 78 L40 42 L53 78 L72 20"
        fill="none"
        stroke="currentColor"
        stroke-width="9"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>
  );
}
