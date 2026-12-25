/** PeakReady mark: a peak-rate curve falling with window length, its first (hardest) minute marked in session orange. */
export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect x="1" y="1" width="30" height="30" fill="#111827" />
      <path d="M6 7 C 9 17, 14 21, 26 23" stroke="#fff" strokeWidth="2.4" fill="none" />
      <path d="M6 26h20" stroke="#fff" strokeWidth="1.2" />
      <rect x="4" y="5" width="4" height="4" fill="#ea580c" />
    </svg>
  );
}
