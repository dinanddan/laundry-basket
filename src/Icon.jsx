const paths = {
  laundry: <><rect x="4" y="3" width="16" height="18" rx="3" /><path d="M4 8h16M8 5.5h.01M11 5.5h.01" /><circle cx="12" cy="14.5" r="3.5" /><path d="M8.8 15c1-.7 2-.7 3.2 0s2.2.7 3.2 0" /></>,
  shirt: <path d="m8 4-5 3 2.5 4L8 9.5V20h8V9.5l2.5 1.5L21 7l-5-3a4 4 0 0 1-8 0Z" />,
  basket: <><path d="m4 10 2 10h12l2-10ZM8 10l4-6 4 6M10 14v2m4-2v2" /><path d="M3 10h18" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  trash: <><path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5" /></>,
  check: <path d="m5 12 4 4L19 6" />,
  minus: <path d="M6 12h12" />,
  care: <><path d="m3 8 2 11h14l2-11M4 12c2 0 2-2 4-2s2 2 4 2 2-2 4-2 2 2 4 2" /><path d="M11 15h2" /></>,
  history: <><path d="M4 11a8 8 0 1 1 2 6m-2-6V5m0 6h6m2-3v4l3 2" /></>,
  plan: <><rect x="5" y="4" width="14" height="16" rx="2" /><path d="m8 9 1 1 2-2m2 1h3M8 14h8m-8 3h5" /></>,
}

export default function Icon({ name, size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round"
      aria-hidden="true" focusable="false">
      {paths[name]}
    </svg>
  )
}
