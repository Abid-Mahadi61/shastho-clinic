export default function Logo({ size = 28 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" aria-hidden="true">
      <rect x="1" y="1" width="34" height="34" rx="9" fill="none" stroke="#7FD1B9" strokeWidth="2" />
      <path d="M18 10v16M10 18h16" stroke="#7FD1B9" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}
