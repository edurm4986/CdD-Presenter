/** Iconos vectoriales propios de trazo limpio para la barra y controles. */

interface P {
  size?: number
}

const base = (size: number) => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const
})

export const IconSearch = ({ size = 18 }: P): JSX.Element => (
  <svg {...base(size)}>
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </svg>
)

export const IconFont = ({ size = 18 }: P): JSX.Element => (
  <svg {...base(size)}>
    <path d="M4 20 10.5 4h3L20 20" />
    <path d="M6.5 14h11" />
  </svg>
)

export const IconTheme = ({ size = 18 }: P): JSX.Element => (
  <svg {...base(size)}>
    <rect x="3" y="4" width="18" height="14" rx="2" />
    <path d="M8 20h8M12 18v2M7 9h6M7 13h10" />
  </svg>
)

export const IconShow = ({ size = 18 }: P): JSX.Element => (
  <svg {...base(size)}>
    <polygon points="6,4 20,12 6,20" fill="currentColor" stroke="none" />
  </svg>
)

export const IconEdit = ({ size = 18 }: P): JSX.Element => (
  <svg {...base(size)}>
    <path d="M12 20h9" />
    <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
  </svg>
)

export const IconBible = ({ size = 18 }: P): JSX.Element => (
  <svg {...base(size)}>
    <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v18H6.5A2.5 2.5 0 0 1 4 18.5Z" />
    <path d="M4 18.5A2.5 2.5 0 0 1 6.5 16H20" />
    <path d="M12 7v6M9.5 9.5h5" />
  </svg>
)

export const IconLibrary = ({ size = 18 }: P): JSX.Element => (
  <svg {...base(size)}>
    <path d="M4 19.5V5a2 2 0 0 1 2-2h4v18H6a2 2 0 0 1-2-1.5Z" />
    <path d="M10 3h8a2 2 0 0 1 2 2v16h-10V3Z" />
  </svg>
)

export const IconMedia = ({ size = 18 }: P): JSX.Element => (
  <svg {...base(size)}>
    <rect x="3" y="5" width="18" height="14" rx="2" />
    <circle cx="8.5" cy="10" r="1.5" />
    <path d="m21 15-5-5-6 6-2-2-5 5" />
  </svg>
)

export const IconAudio = ({ size = 16 }: P): JSX.Element => (
  <svg {...base(size)}>
    <path d="M9 18V5l12-2v13" />
    <circle cx="6" cy="18" r="3" />
    <circle cx="18" cy="16" r="3" />
  </svg>
)

export const IconTimer = ({ size = 16 }: P): JSX.Element => (
  <svg {...base(size)}>
    <circle cx="12" cy="13" r="8" />
    <path d="M12 9v4l2.5 2.5M9 2h6" />
  </svg>
)

export const IconMessage = ({ size = 16 }: P): JSX.Element => (
  <svg {...base(size)}>
    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2Z" />
  </svg>
)

export const IconLayers = ({ size = 16 }: P): JSX.Element => (
  <svg {...base(size)}>
    <polygon points="12 2 2 7 12 12 22 7 12 2" />
    <polyline points="2 12 12 17 22 12" />
    <polyline points="2 17 12 22 22 17" />
  </svg>
)

export const IconClear = ({ size = 16 }: P): JSX.Element => (
  <svg {...base(size)}>
    <circle cx="12" cy="12" r="9" />
    <path d="m15 9-6 6M9 9l6 6" />
  </svg>
)

export const IconPlay = ({ size = 16 }: P): JSX.Element => (
  <svg {...base(size)}>
    <polygon points="6,4 20,12 6,20" fill="currentColor" stroke="none" />
  </svg>
)

export const IconPause = ({ size = 16 }: P): JSX.Element => (
  <svg {...base(size)}>
    <rect x="6" y="4" width="4" height="16" fill="currentColor" stroke="none" />
    <rect x="14" y="4" width="4" height="16" fill="currentColor" stroke="none" />
  </svg>
)

export const IconLoop = ({ size = 16 }: P): JSX.Element => (
  <svg {...base(size)}>
    <path d="m17 2 4 4-4 4" />
    <path d="M3 11V9a4 4 0 0 1 4-4h14" />
    <path d="m7 22-4-4 4-4" />
    <path d="M21 13v2a4 4 0 0 1-4 4H3" />
  </svg>
)

export const IconVolume = ({ size = 16 }: P): JSX.Element => (
  <svg {...base(size)}>
    <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
    <path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14" />
  </svg>
)

export const IconMute = ({ size = 16 }: P): JSX.Element => (
  <svg {...base(size)}>
    <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
    <path d="m22 9-6 6M16 9l6 6" />
  </svg>
)

export const IconSlide = ({ size = 16 }: P): JSX.Element => (
  <svg {...base(size)}>
    <rect x="3" y="4" width="18" height="14" rx="2" />
    <path d="M7 9h10M7 13h6" />
  </svg>
)

export const IconBlack = ({ size = 16 }: P): JSX.Element => (
  <svg {...base(size)}>
    <rect x="3" y="5" width="18" height="14" rx="2" fill="currentColor" />
  </svg>
)

export const IconPlus = ({ size = 14 }: P): JSX.Element => (
  <svg {...base(size)}>
    <path d="M12 5v14M5 12h14" />
  </svg>
)

export const IconTrash = ({ size = 14 }: P): JSX.Element => (
  <svg {...base(size)}>
    <path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14" />
  </svg>
)

export const IconLogo = ({ size = 18 }: P): JSX.Element => (
  <svg {...base(size)}>
    <path d="M12 3 4 7v5c0 5 3.4 8.5 8 9 4.6-.5 8-4 8-9V7l-8-4Z" />
    <path d="M12 8v6M9.5 11h5" />
  </svg>
)
