const ICONS = {
  leaf: (
    <>
      <path d="M5 19c0-8 6-14 14-14 0 8-6 14-14 14z" />
      <path d="M5 19l9-9" />
    </>
  ),
  lotus: (
    <>
      <path d="M12 18c-3-2-4-5-4-8 2 1 4 3 4 8z" />
      <path d="M12 18c3-2 4-5 4-8-2 1-4 3-4 8z" />
      <path d="M12 18c-1-4 0-8 0-11 0 3 1 7 0 11z" />
      <path d="M4 16c3 2 5 2 8 2s5 0 8-2" />
    </>
  ),
  spark: <path d="M13 2L4 14h7l-1 8 9-12h-7z" />,
  flower: (
    <>
      <circle cx="12" cy="10" r="2.2" />
      <path d="M12 7.8C10 4 14 4 12 7.8M14.2 10c3.8-2 3.8 2 0 0M12 12.2c2 3.8-2 3.8 0 0M9.8 10C6 12 6 8 9.8 10" />
      <path d="M12 13v8M12 18c2-2 4-2 5-1" />
    </>
  ),
  drop: (
    <>
      <path d="M12 3c3.5 4.5 6 7.6 6 10.8a6 6 0 0 1-12 0C6 10.6 8.5 7.5 12 3z" />
      <path d="M9.5 14.5a2.6 2.6 0 0 0 2.5 2.5" />
    </>
  ),
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6" />
    </>
  )
};

export default function ProductStoryIcon({ name, className = '' }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {ICONS[name] || ICONS.spark}
    </svg>
  );
}
