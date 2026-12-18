/** Ember Design's mark: the Ember flame over a pen nib. */
export function Logo({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <defs>
        <linearGradient id="ember-g" x1="0" y1="1" x2="0.6" y2="0">
          <stop offset="0" stopColor="#ff6a00" />
          <stop offset="0.6" stopColor="#ff9f0a" />
          <stop offset="1" stopColor="#ffd27a" />
        </linearGradient>
      </defs>
      <path
        d="M16 2.5c1.2 4.3 5.9 6.6 7.9 11.2 2.4 5.6-.9 12.8-7.9 13.8-7 -1-10.3-8.2-7.9-13.8 1-2.3 2.6-3.6 3.6-5.6.6 2.2 1.6 3.3 3 3.9C14.3 9 15 5.5 16 2.5Z"
        fill="url(#ember-g)"
      />
      <path d="M16 15.5l3.2 5.2L16 27.6l-3.2-6.9L16 15.5Z" fill="#1f1300" opacity="0.55" />
      <circle cx="16" cy="20.6" r="1.25" fill="#ffd27a" />
    </svg>
  );
}
