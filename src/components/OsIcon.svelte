<script lang="ts">
  interface Props {
    name: 'apple' | 'windows' | 'linux' | 'play' | 'download' | 'close' | 'chevron' | 'arrow-right';
    size?: number;
  }

  let { name, size = 18 }: Props = $props();
</script>

{#if name === 'apple'}
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="currentColor"
    aria-hidden="true"
  >
    <path
      d="M16.365 12.617c-.022-2.297 1.874-3.404 1.96-3.457-1.069-1.563-2.732-1.777-3.323-1.801-1.415-.144-2.761.833-3.479.833-.718 0-1.829-.812-3.006-.79-1.547.023-2.973.9-3.77 2.286-1.608 2.79-.411 6.924 1.155 9.188.766 1.108 1.678 2.352 2.877 2.308 1.155-.046 1.592-.747 2.989-.747 1.396 0 1.79.747 3.008.724 1.243-.023 2.029-1.13 2.79-2.241.879-1.285 1.241-2.529 1.262-2.594-.027-.012-2.441-.937-2.463-3.709zM14.07 5.833c.637-.771 1.066-1.843.949-2.912-.918.037-2.029.612-2.688 1.383-.59.683-1.106 1.775-.967 2.823 1.023.079 2.069-.522 2.706-1.294z"
    />
  </svg>
{:else if name === 'windows'}
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="currentColor"
    aria-hidden="true"
  >
    <path
      d="M3 4.55 10.65 3.5v7.55H3V4.55zm8.65-1.19L21 2v9.05h-9.35V3.36zM3 12.15h7.65v7.6L3 18.68v-6.53zm8.65 0H21V21l-9.35-1.32v-7.53z"
    />
  </svg>
{:else if name === 'linux'}
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.8"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path d="M9 19c-2.5 0-4-1.2-4-2.5 0-1 .7-1.6 1.5-2.1" />
    <path d="M15 19c2.5 0 4-1.2 4-2.5 0-1-.7-1.6-1.5-2.1" />
    <path d="M7.5 14.4c0-4 1.4-6.4 1.8-8.1A2.75 2.75 0 0 1 12 3.5a2.75 2.75 0 0 1 2.7 2.8c.4 1.7 1.8 4.1 1.8 8.1 0 3.1-1.9 5.1-4.5 5.1s-4.5-2-4.5-5.1z" />
    <path d="M10.8 8.8c.7.5 1.7.5 2.4 0" />
    <circle cx="10.4" cy="6.8" r="0.6" fill="currentColor" stroke="none" />
    <circle cx="13.6" cy="6.8" r="0.6" fill="currentColor" stroke="none" />
  </svg>
{:else if name === 'play'}
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="currentColor"
    aria-hidden="true"
  >
    <path d="M8.5 5.75a1.25 1.25 0 0 1 1.88-1.08l9.25 5.5a1.25 1.25 0 0 1 0 2.16l-9.25 5.5A1.25 1.25 0 0 1 8.5 16.75v-11z" />
  </svg>
{:else if name === 'download'}
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path d="M12 4v11" />
    <path d="m7.5 10.5 4.5 4.5 4.5-4.5" />
    <path d="M5 19h14" />
  </svg>
{:else if name === 'close'}
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    aria-hidden="true"
  >
    <path d="M6 6l12 12M18 6 6 18" />
  </svg>
{:else if name === 'chevron'}
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.9"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path d="m6 9 6 6 6-6" />
  </svg>
{:else if name === 'arrow-right'}
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path d="M5 12h14" />
    <path d="m13 6 6 6-6 6" />
  </svg>
{/if}
