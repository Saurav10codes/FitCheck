/** The FitCheck mark (assets/icon.svg): a T-shirt with a check cut out of it, on the gold accent. */
export function LogoMark({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 128 128" aria-hidden="true" focusable="false">
      <rect width="128" height="128" rx="28" fill="#f5c26b" />
      <path
        fill="#111111"
        d="M45 24h8.5c2.2 7.2 6.1 10.8 10.5 10.8S72.3 31.2 74.5 24H83l29 18.5-10.5 19-10.5-6.2V102a6 6 0 0 1-6 6H43a6 6 0 0 1-6-6V55.3l-10.5 6.2L16 42.5z"
      />
      <path
        fill="none"
        stroke="#f5c26b"
        strokeWidth="11"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M48.5 77.5l11.5 11.5 22-25"
      />
    </svg>
  );
}

/** Mark + name, for page headers. */
export function Wordmark({ size = 22 }: { size?: number }) {
  return (
    <span className="wordmark">
      <LogoMark size={size} />
      FitCheck
    </span>
  );
}
