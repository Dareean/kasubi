export function KasubiMark({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M3 11.5 12 4.5l9 7" />
      <path d="M6.5 10.5V19h11v-8.5" />
      <path d="M9.5 15h1.5l1-2 1.5 3 1-1.5h1" />
    </svg>
  )
}
