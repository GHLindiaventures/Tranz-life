const ICONS = {
  home: <path d="M4 11l8-7 8 7v9h-5v-6h-6v6H4z" />,
  insider: <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />,
  products: (
    <>
      <rect x="7" y="9" width="10" height="12" rx="2.5" />
      <path d="M8 4.5h8V9H8zM10 14h4" />
    </>
  ),
  benefits: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M8.5 12.3l2.4 2.4 4.6-5" />
    </>
  ),
  process: (
    <>
      <circle cx="6" cy="7" r="2.2" />
      <circle cx="18" cy="9" r="2.2" />
      <circle cx="11" cy="17.5" r="2.2" />
      <path d="M8.1 7.4l7.7 1.2M7.1 9l2.9 6.5M16.6 10.8l-4.1 4.9" />
    </>
  ),
  science: <path d="M8 3c0 5 8 5 8 9s-8 4-8 9M16 3c0 5-8 5-8 9s8 4 8 9M9.5 6.5h5M9.5 17.5h5" />,
  lab: <path d="M9.5 3h5M10.5 3v6l-5 9a2 2 0 0 0 1.8 3h9.4a2 2 0 0 0 1.8-3l-5-9V3M7.6 15h8.8" />,
  finder: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M15.5 8.5l-2 5-5 2 2-5z" />
    </>
  ),
  shop: <path d="M5 8h14l-1.2 12H6.2zM9 8V6a3 3 0 0 1 6 0v2" />,
  contact: <path d="M4 5h16v11H9l-5 4zM8 10h8" />
};

export default function SectionIcon({ id }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {ICONS[id] || ICONS.home}
    </svg>
  );
}
