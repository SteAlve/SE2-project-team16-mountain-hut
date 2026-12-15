/**
 * The illustration of the Page not found page (docs/mockups/page-not-found, Figma component
 * "Illustration / Page not found"): the mountains of the hut and a trail that stops at a signpost,
 * with plates painted red-white-red like the CAI signs. Inline, not an <img>, so the plates use the
 * mono font of the page. Only decoration: hidden from screen readers. The edges fade in the CSS.
 */
export function NotFoundIllustration({ className }) {
  return (
    <svg
      className={className}
      width="320"
      height="200"
      viewBox="0 0 320 200"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M0 150 L48 92 L78 118 L128 44 L170 98 L196 72 L238 112 L270 64 L320 128 V200 H0 Z" fill="var(--moss-soft)" />
      <path d="M128 44 L114.5 64 L122 60 L130 67 L137 61 L143.5 64 Z" fill="var(--snow)" />
      <path d="M270 64 L259 80 L266 77 L272 83 L278 77 L282.5 80 Z" fill="var(--snow)" />
      <path d="M0 172 L36 136 L64 154 L100 120 L136 150 L160 140 L196 164 H320 V200 H0 Z" fill="var(--line)" />
      <path d="M0 200 V180 C60 168 120 170 180 175 C230 179 280 173 320 167 V200 Z" fill="var(--stone)" fillOpacity="0.16" />
      <path
        d="M22 199 C56 191 92 185 128 183 C150 182 166 182 182 183"
        stroke="var(--stone)"
        strokeWidth="3"
        strokeLinecap="round"
        strokeDasharray="1 9"
      />
      <ellipse cx="210" cy="181" rx="16" ry="4" fill="var(--stone)" fillOpacity="0.28" />
      <rect x="206" y="88" width="8" height="93" rx="2" fill="var(--pine)" />
      <rect x="204" y="85" width="12" height="5" rx="2" fill="var(--pine-deep)" />

      <rect x="176" y="96" width="10" height="26" fill="var(--blaze)" />
      <rect x="186" y="96" width="52" height="26" fill="var(--snow)" />
      <path d="M238 96 H246 L259 109 L246 122 H238 Z" fill="var(--blaze)" />
      <path d="M176 96 H246 L259 109 L246 122 H176 Z" stroke="var(--ink)" strokeOpacity="0.18" />
      <text x="212" y="109" textAnchor="middle" dominantBaseline="central" fill="var(--ink)" fontFamily="var(--font-mono)" fontSize="15" fontWeight="500">
        404
      </text>

      <path d="M154 145 L167 132 H175 V158 H167 Z" fill="var(--blaze)" />
      <rect x="175" y="132" width="52" height="26" fill="var(--snow)" />
      <rect x="227" y="132" width="10" height="26" fill="var(--blaze)" />
      <path d="M154 145 L167 132 H237 V158 H167 Z" stroke="var(--ink)" strokeOpacity="0.18" />
      <text x="201" y="145" textAnchor="middle" dominantBaseline="central" fill="var(--ink)" fontFamily="var(--font-mono)" fontSize="15" fontWeight="500">
        ? h
      </text>
    </svg>
  );
}
