export function CrewLifeMark({ size = 28 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <circle cx="18" cy="18" r="16" stroke="url(#cl-orbit)" strokeWidth="2.2" strokeLinecap="round" strokeDasharray="78 24" />
      <path
        d="M11.5 22.5C15.5 22.5 21 17.5 25.2 12.2"
        stroke="#9A60EC"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M25.6 11.4L20.4 12.8L22.6 14.4L24.2 16.6L25.6 11.4Z"
        fill="#F9D8A1"
      />
      <defs>
        <linearGradient id="cl-orbit" x1="2" y1="34" x2="34" y2="2" gradientUnits="userSpaceOnUse">
          <stop stopColor="#552D9C" />
          <stop offset="0.65" stopColor="#9A60EC" />
          <stop offset="1" stopColor="#F9D8A1" />
        </linearGradient>
      </defs>
    </svg>
  );
}
