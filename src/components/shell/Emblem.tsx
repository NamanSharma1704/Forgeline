/**
 * The emblem: the Forgeline crest, the same artwork as the app icon (src/app/icon.svg), drawn inline
 * so it is crisp at any size and needs no request. The icon's two hairline rings are left out: at
 * bar size they would be a tenth of a pixel. Used once per page, so the gradient ids cannot clash.
 */
export function Emblem({ size = 28 }: { size?: number }) {
  return (
    <svg
      className="wordmark__emblem"
      width={size}
      height={size}
      viewBox="0 0 512 512"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id="crest-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#131722" />
          <stop offset="55%" stopColor="#0A0D13" />
          <stop offset="100%" stopColor="#05070A" />
        </linearGradient>
        <linearGradient id="crest-gold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#F7E5B2" />
          <stop offset="42%" stopColor="#D4B06E" />
          <stop offset="100%" stopColor="#876832" />
        </linearGradient>
        <linearGradient id="crest-gold-light" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFF2CC" />
          <stop offset="50%" stopColor="#D9B675" />
          <stop offset="100%" stopColor="#96753B" />
        </linearGradient>
        <linearGradient id="crest-cyan" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#B8F7FF" />
          <stop offset="50%" stopColor="#4DD4E8" />
          <stop offset="100%" stopColor="#1D8DA1" />
        </linearGradient>
        <linearGradient id="crest-blade" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#B8C4D4" />
        </linearGradient>
      </defs>

      {/* The chamfered frame: gold rim, dark gap, panel. */}
      <polygon points="94,14 418,14 498,94 498,418 418,498 94,498 14,418 14,94" fill="url(#crest-gold)" />
      <polygon points="101,26 411,26 486,101 486,411 411,486 101,486 26,411 26,101" fill="#090B0E" />
      <polygon points="106,34 406,34 478,106 478,406 406,478 106,478 34,406 34,106" fill="url(#crest-bg)" />

      {/* Outer crescent wings. */}
      <path
        d="M256,418 C148,392 84,302 88,186 C116,246 164,296 226,324 L214,360 C178,342 150,316 130,284 C144,340 192,380 256,396 Z"
        fill="url(#crest-gold)"
      />
      <path
        d="M256,418 C364,392 428,302 424,186 C396,246 348,296 286,324 L298,360 C334,342 362,316 382,284 C368,340 320,380 256,396 Z"
        fill="url(#crest-gold)"
      />

      {/* Inner petals. */}
      <path d="M196,294 C156,248 142,188 164,126 C176,174 198,214 228,246 Z" fill="url(#crest-gold-light)" />
      <path d="M316,294 C356,248 370,188 348,126 C336,174 314,214 284,246 Z" fill="url(#crest-gold-light)" />

      {/* The blade, its shaded half, and the cyan core. */}
      <polygon points="256,76 292,168 272,332 256,356 240,332 220,168" fill="url(#crest-blade)" />
      <polygon points="256,76 292,168 272,332 256,356" fill="#000000" fillOpacity="0.14" />
      <polygon points="256,172 282,220 256,268 230,220" fill="#090B0E" stroke="url(#crest-gold)" strokeWidth="5" />
      <polygon points="256,184 272,220 256,256 240,220" fill="url(#crest-cyan)" />

      {/* The diamond finial. */}
      <polygon points="256,386 274,408 256,430 238,408" fill="url(#crest-gold)" />
      <polygon points="256,397 265,408 256,419 247,408" fill="url(#crest-cyan)" />
    </svg>
  );
}
