import { cn } from '@/lib/utils'

interface SeshatLogoProps {
  className?: string
}

/**
 * Seshat brand mark + wordmark:
 * - Light mode: renders the high-res transparent PNG asset.
 * - Dark mode: renders a crisp matching SVG mark + light wordmark for full contrast.
 */
export default function SeshatLogo({ className }: SeshatLogoProps) {
  return (
    <span className={cn('inline-flex items-center select-none', className)}>
      <img
        src="./seshat-logo.png"
        alt="Seshat"
        className="h-6 w-auto object-contain dark:hidden"
      />
      <span className="hidden items-center gap-2 dark:inline-flex" aria-label="Seshat">
        <svg
          width="24"
          height="24"
          viewBox="0 0 64 64"
          fill="none"
          aria-hidden="true"
          className="shrink-0"
        >
          <line x1="16" y1="20" x2="48" y2="16" stroke="#E6E4DD" strokeWidth="5" strokeLinecap="round" />
          <line x1="16" y1="20" x2="32" y2="50" stroke="#E6E4DD" strokeWidth="5" strokeLinecap="round" />
          <line x1="48" y1="16" x2="32" y2="50" stroke="#E6E4DD" strokeWidth="5" strokeLinecap="round" />
          <circle cx="16" cy="20" r="8.5" fill="#6374FF" />
          <circle cx="48" cy="16" r="8.5" fill="#E6E4DD" />
          <circle cx="32" cy="50" r="8.5" fill="#EA6A3D" />
        </svg>
        <span className="text-[17px] font-semibold tracking-tight text-[#F5F4F0]">
          Seshat
        </span>
      </span>
    </span>
  )
}
