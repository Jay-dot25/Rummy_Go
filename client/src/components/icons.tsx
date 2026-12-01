/**
 * RummyGo bespoke icon set.
 *
 * A single-weight, solid-glyph system drawn for the RummyGo table UI.
 * These are NOT the Feather/Lucide outline family: glyphs are filled
 * silhouettes with a 24px grid, tuned for dense dark-felt UI at 12-20px.
 * Props mirror the minimal SVG component contract used across the app.
 */
import React from "react";

export type IconProps = React.SVGProps<SVGSVGElement> & {
  size?: number | string;
};

const Svg: React.FC<IconProps & { children: React.ReactNode }> = ({
  size = 24,
  children,
  ...props
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="currentColor"
    aria-hidden="true"
    focusable="false"
    {...props}
  >
    {children}
  </svg>
);

const strokeProps = {
  fill: "none" as const,
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

export const X: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <rect x="9.1" y="2.6" width="5.8" height="18.8" rx="1.5" transform="rotate(45 12 12)" />
    <rect x="9.1" y="2.6" width="5.8" height="18.8" rx="1.5" transform="rotate(-45 12 12)" />
  </Svg>
);

export const Check: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path d="M4.2 12.8l5 5L19.8 6.9l-2.3-2.3-8.3 8.3-2.9-2.8L4.2 12.8z" />
  </Svg>
);

export const CheckCircle2: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path
      fillRule="evenodd"
      d="M12 2a10 10 0 100 20 10 10 0 000-20zm4.9 7.1l-6 6-3-3 1.8-1.8 1.2 1.2 4.2-4.2 1.8 1.8z"
    />
  </Svg>
);

export const XCircle: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path
      fillRule="evenodd"
      d="M12 2a10 10 0 100 20 10 10 0 000-20zm-3.2 7l1.5 1.5L8 13.3l1.4 1.4 2.3-2.3 2.3 2.3 1.4-1.4-2.3-2.3 2.3-2.3-1.4-1.4-2.3 2.3L8.8 9z"
    />
  </Svg>
);

export const Trophy: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path
      fillRule="evenodd"
      d="M7 3h10v2.5h4v1.6c0 2.6-1.7 4.7-4.1 5A6.1 6.1 0 0113 17.7V20h3.2v2H7.8v-2H11v-2.3a6.1 6.1 0 01-3.9-5.6c-2.4-.3-4.1-2.4-4.1-5V5.5h4V3zm12.4 4.5h-2.1v3.7c.8-.5 1.4-1.5 1.6-3.1l.5-.6zm-14.8 0v.6c.2 1.6.8 2.6 1.6 3.1V7.5H4.6z"
    />
  </Svg>
);

export const Award: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path
      fillRule="evenodd"
      d="M12 2a7.5 7.5 0 00-4.9 13.3L5.4 22l6.6-2.9L18.6 22l-1.7-6.7A7.5 7.5 0 0012 2zm0 4a3.5 3.5 0 110 7 3.5 3.5 0 010-7z"
    />
  </Svg>
);

export const Crown: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path d="M3.5 7.2l4.9 3.9L12 4.6l3.6 6.5 4.9-3.9-1.5 10.3H5L3.5 7.2z" />
    <rect x="5.2" y="19" width="13.6" height="2.2" rx="1" />
  </Svg>
);

export const Star: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path d="M12 2l3 6.4 7 .8-5.2 4.8 1.4 6.9L12 17.4 5.8 20.9l1.4-6.9L2 9.2l7-.8L12 2z" />
  </Svg>
);

export const ArrowRight: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <rect x="2.5" y="10.2" width="12.5" height="3.6" rx="1" />
    <path d="M13.5 4.5l8.5 7.5-8.5 7.5 1.8-3.2L13.5 13v-2l1.8-1.4-1.8-3.3z" />
  </Svg>
);

export const ArrowLeft: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <rect x="9" y="10.2" width="12.5" height="3.6" rx="1" />
    <path d="M10.5 4.5L2 12l8.5 7.5-1.8-3.2L10.5 13v-2l-1.8-1.4L10.5 6.3l0 0z" />
  </Svg>
);

export const ArrowUpDown: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path d="M7.6 2.5L3.2 8h3v5h4.6V8h3L7.6 2.5z" />
    <path d="M16.4 21.5l4.4-5.5h-3v-5H13.2v5h-3l6.2 5.5z" />
  </Svg>
);

export const Plus: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <rect x="10.3" y="2.8" width="3.4" height="18.4" rx="1.1" />
    <rect x="2.8" y="10.3" width="18.4" height="3.4" rx="1.1" />
  </Svg>
);

export const RefreshCw: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path fillRule="evenodd" d="M12 2.5a9.5 9.5 0 019.2 11.2l-2.2-.7A7.5 7.5 0 1012 19.5c2 0 3.8-.8 5.2-2l1.8 2.4A9.5 9.5 0 1112 2.5z" />
    <path d="M17.4 14.2l4.9 1.1-1.6-4.8-3.3 3.7z" />
  </Svg>
);

export const RotateCw: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path fillRule="evenodd" d="M12 4a8 8 0 018 8h-2.4A5.6 5.6 0 1112 6.4V4z" />
    <path d="M18.5 4.5l1.9 5.6-5.4-2 3.5-3.6z" />
  </Svg>
);

export const RotateCcw: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <g transform="translate(24 0) scale(-1 1)">
      <path fillRule="evenodd" d="M12 4a8 8 0 018 8h-2.4A5.6 5.6 0 1112 6.4V4z" />
      <path d="M18.5 4.5l1.9 5.6-5.4-2 3.5-3.6z" />
    </g>
  </Svg>
);

export const Loader2: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path d="M12 3a9 9 0 019 9h-3.4A5.6 5.6 0 0012 6.4V3z" />
    <path d="M12 21a9 9 0 01-9-9h3.4A5.6 5.6 0 0012 17.6V21z" opacity="0.45" />
  </Svg>
);

export const Clock: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path
      fillRule="evenodd"
      d="M12 2a10 10 0 100 20 10 10 0 000-20zm1.2 5h-2.4v6.1l4.6 2.8 1.2-2-3.4-2V7z"
    />
  </Svg>
);

export const Lock: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path
      fillRule="evenodd"
      d="M12 2a5 5 0 00-5 5v3H5.5A1.5 1.5 0 004 11.5v9A2.5 2.5 0 006.5 23h11a2.5 2.5 0 002.5-2.5v-9a1.5 1.5 0 00-1.5-1.5H17V7a5 5 0 00-5-5zm-2.4 8V7a2.4 2.4 0 014.8 0v3H9.6z"
    />
  </Svg>
);

export const Unlock: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path
      fillRule="evenodd"
      d="M12 2a5 5 0 00-4.6 3.3l2 1.3A2.6 2.6 0 0112 4.4a2.6 2.6 0 012.4 3.3v2.7H5.5A1.5 1.5 0 004 12v9A2.5 2.5 0 006.5 24h11A2.5 2.5 0 0020 21v-9a1.5 1.5 0 00-1.5-1.5h-8V8.1A4.6 4.6 0 0112 2z"
      transform="translate(0 -1) scale(1 0.96)"
    />
  </Svg>
);

export const Shield: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path d="M12 2.2l7.8 2.9v6.1c0 4.9-3.3 9.2-7.8 10.8-4.5-1.6-7.8-5.9-7.8-10.8V5.1L12 2.2z" />
  </Svg>
);

export const ShieldCheck: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path
      fillRule="evenodd"
      d="M12 2.2l7.8 2.9v6.1c0 4.9-3.3 9.2-7.8 10.8-4.5-1.6-7.8-5.9-7.8-10.8V5.1L12 2.2zm3.6 6.6l-4.6 4.6-2-2-1.6 1.6 3.6 3.6 6.2-6.2-1.6-1.6z"
    />
  </Svg>
);

export const ShieldAlert: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path
      fillRule="evenodd"
      d="M12 2.2l7.8 2.9v6.1c0 4.9-3.3 9.2-7.8 10.8-4.5-1.6-7.8-5.9-7.8-10.8V5.1L12 2.2zM12 6.6a1.6 1.6 0 00-1.6 1.6v4.6a1.6 1.6 0 003.2 0V8.2A1.6 1.6 0 0012 6.6zm0 9.2a1.6 1.6 0 100 3.2 1.6 1.6 0 000-3.2z"
    />
  </Svg>
);

export const Video: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <rect x="2" y="6" width="13" height="12" rx="2" />
    <path d="M15 10.3l7-3.8v11l-7-3.8v-3.4z" />
  </Svg>
);

export const VideoOff: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <rect x="2" y="6" width="13" height="12" rx="2" />
    <path d="M15 10.3l7-3.8v11l-7-3.8v-3.4z" />
    <rect x="9.6" y="-2" width="3.4" height="30" rx="1" transform="rotate(45 12 12)" />
  </Svg>
);

export const Mic: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <rect x="9" y="2" width="6" height="11.5" rx="3" />
    <path d="M5.4 11.4a1.4 1.4 0 012.8 0 3.8 3.8 0 007.6 0 1.4 1.4 0 012.8 0 6.6 6.6 0 01-5.2 6.5v2.3h3.4v2H4.2v-2h3.4v-2.3a6.6 6.6 0 01-2.2-6.5z" />
  </Svg>
);

export const MicOff: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <rect x="9" y="2" width="6" height="11.5" rx="3" />
    <path d="M5.4 11.4a1.4 1.4 0 012.8 0 3.8 3.8 0 007.6 0 1.4 1.4 0 012.8 0 6.6 6.6 0 01-5.2 6.5v2.3h3.4v2H4.2v-2h3.4v-2.3a6.6 6.6 0 01-2.2-6.5z" />
    <rect x="14.6" y="-3" width="2.6" height="30" rx="1" transform="rotate(45 12 12)" />
  </Svg>
);

export const Volume2: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path d="M4 9.5h4L13 5v14l-5-4.5H4v-5z" />
    <path d="M16.2 9a3.6 3.6 0 010 6" {...strokeProps} strokeWidth={2.2} />
    <path d="M18.6 6.3a7 7 0 010 11.4" {...strokeProps} strokeWidth={2.2} />
  </Svg>
);

export const VolumeX: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path d="M4 9.5h4L13 5v14l-5-4.5H4v-5z" />
    <path d="M17 10l5 5m0-5l-5 5" {...strokeProps} strokeWidth={2.2} />
  </Svg>
);

export const User: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <circle cx="12" cy="7.6" r="4.2" />
    <path d="M2.8 21.4c0-4.2 4-6.9 9.2-6.9s9.2 2.7 9.2 6.9v.6H2.8v-.6z" />
  </Svg>
);

export const Users: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <circle cx="8.4" cy="8.4" r="3.7" />
    <path d="M1.5 19.6c0-3.6 3-5.9 6.9-5.9 2 0 3.6.5 4.9 1.5-1 .9-1.6 2.5-1.6 4.4h-10.2z" />
    <circle cx="16.8" cy="8.8" r="3" />
    <path d="M22.5 18.4c0-3-2.4-5-5.6-5-1 0-2 .2-2.9.7 2 1.7 3 4.5 3 7.3h5.5z" />
  </Svg>
);

export const UserPlus: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <circle cx="9.5" cy="7.6" r="4.1" />
    <path d="M1.8 21.4c0-4 3.8-6.6 7.7-6.6 1.5 0 2.8.3 4 1v7H1.8v-1.4z" />
    <rect x="17.2" y="11.5" width="2.6" height="9" rx="0.8" />
    <rect x="14" y="14.7" width="9" height="2.6" rx="0.8" />
  </Svg>
);

export const UserCheck: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <circle cx="9" cy="7.6" r="4.1" />
    <path d="M1.5 21.4c0-4 3.7-6.6 7.5-6.6 1.4 0 2.7.2 3.8.8l-.6 2.2c-.6-.2-1.1-.3-3.2-.3-2.9 0-5.3 1.7-5.3 3.9v1h10.6l.4 1.5H1.5v-2.5z" />
    <path d="M15.5 14.5l2.3 2.3 4.7-4.7-1.7-1.7-3 3-.6-.6-1.7 1.7z" />
  </Svg>
);

export const LogOut: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path d="M12.5 3H5A1.5 1.5 0 003.5 4.5v15A1.5 1.5 0 005 21h7.5v-2.5H6V5.5h6.5V3z" />
    <path d="M21.5 12l-5.2-5.2v3.4h-6.6v3.6h6.6v3.4L21.5 12z" />
  </Svg>
);

export const Home: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path d="M12 2.3L2 11.3h2.6v9.2A1.5 1.5 0 006.1 22h4.4v-6.2h3V22h4.4a1.5 1.5 0 001.5-1.5v-9.2H22L12 2.3z" />
  </Svg>
);

export const BookOpen: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path d="M10.8 5.6C9.3 4.5 7.2 4 4.6 4H2.5v15.5h2.1c2.6 0 4.7.5 6.2 1.7V5.6z" />
    <path d="M13.2 5.6c1.5-1.1 3.6-1.6 6.2-1.6h2.1v15.5h-2.1c-2.6 0-4.7.5-6.2 1.7V5.6z" />
  </Svg>
);

export const History: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path
      fillRule="evenodd"
      d="M11 2.8a9.2 9.2 0 018.9 7.5l-2.1.6a7 7 0 10.5 5.4H15l3.6 4.5 3.5-4.5h-2.6a9.2 9.2 0 01-8.4-13.5zM12 7h-1.8v5.5l4.3 2.6 1-1.7-3.5-2.1V7z"
    />
  </Svg>
);

export const HelpCircle: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path
      fillRule="evenodd"
      d="M12 2a10 10 0 100 20 10 10 0 000-20zm0 13.2a1.6 1.6 0 100 3.2 1.6 1.6 0 000-3.2zm0-11a4 4 0 00-4 4h2.2a1.8 1.8 0 113.1 1.2c-.8.6-1.5 1-1.5 2.4h2.2c0-2.4 1.9-3 3-4.1A4 4 0 0012 4.2z"
    />
  </Svg>
);

export const Search: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path
      fillRule="evenodd"
      d="M10.5 3a7.5 7.5 0 105.9 12.2l4.4 4.4 1.7-1.7-4.4-4.4A7.5 7.5 0 0010.5 3zm0 2.6a4.9 4.9 0 110 9.8 4.9 4.9 0 010-9.8z"
    />
  </Svg>
);

export const KeyRound: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path
      fillRule="evenodd"
      d="M8.5 9a5.5 5.5 0 100 11 5.5 5.5 0 000-11zm0 2.6a2.9 2.9 0 110 5.8 2.9 2.9 0 010-5.8z"
    />
    <path d="M12.8 12.6l8.6-8.6 1.9 1.9-1.4 1.4-1.6-1.6-2.2 2.2 1.3 1.3-1.6 1.6-2.2-2.2-2.9 2.9-1.9-1.9z" />
  </Svg>
);

export const Layers: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path d="M12 2.3l9.2 5.1L12 12.5 2.8 7.4 12 2.3z" />
    <path d="M3.4 11.6l8.6 4.8 8.6-4.8 1.4.8-10 5.6-10-5.6 1.4-.8z" opacity="0.75" />
    <path d="M3.4 16.1l8.6 4.8 8.6-4.8 1.4.8-10 5.6-10-5.6 1.4-.8z" opacity="0.5" />
  </Svg>
);

export const Copy: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path fillRule="evenodd" d="M8 3h11a2 2 0 012 2v11h-2V5H8V3z" />
    <path
      fillRule="evenodd"
      d="M5 8h9a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2v-9a2 2 0 012-2zm0 2v7h7v-7H5z"
    />
  </Svg>
);

export const Play: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path d="M8.5 5v14l12-7-12-7z" />
  </Svg>
);

export const Share2: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path d="M7.3 10.6l9.5-4.9M7.3 13.4l9.5 4.9" {...strokeProps} strokeWidth={2.1} />
    <circle cx="5.5" cy="12" r="2.6" />
    <circle cx="18.5" cy="5.5" r="2.6" />
    <circle cx="18.5" cy="18.5" r="2.6" />
  </Svg>
);

export const Eye: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path
      fillRule="evenodd"
      d="M12 4.8C6.9 4.8 2.9 8.2 1 12c1.9 3.8 5.9 7.2 11 7.2S22.1 15.8 24 12c-1.9-3.8-5.9-7.2-12-7.2zm0 3a4.2 4.2 0 110 8.4 4.2 4.2 0 010-8.4z"
      transform="translate(0 0) scale(0.92) translate(1 1)"
    />
  </Svg>
);

export const EyeOff: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path
      fillRule="evenodd"
      d="M12 4.8C6.9 4.8 2.9 8.2 1 12c1.9 3.8 5.9 7.2 11 7.2S22.1 15.8 24 12c-1.9-3.8-5.9-7.2-12-7.2zm0 3a4.2 4.2 0 110 8.4 4.2 4.2 0 010-8.4z"
      transform="translate(0 0) scale(0.92) translate(1 1)"
    />
    <rect x="15" y="-2" width="3" height="30" rx="1" transform="rotate(45 12 12)" />
  </Svg>
);

export const Globe: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="9.2" fill="none" stroke="currentColor" strokeWidth="2" />
    <ellipse cx="12" cy="12" rx="4.4" ry="9.2" fill="none" stroke="currentColor" strokeWidth="1.6" />
    <path d="M2.8 12h18.4" stroke="currentColor" strokeWidth="1.6" />
  </Svg>
);

export const BarChart3: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <rect x="3.5" y="13" width="4.8" height="8" rx="0.9" />
    <rect x="9.6" y="8" width="4.8" height="13" rx="0.9" />
    <rect x="15.7" y="3" width="4.8" height="18" rx="0.9" />
  </Svg>
);

export const Edit3: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path d="M3.5 20.5l1.2-4.8L14.3 6a2.35 2.35 0 013.3 3.3L8 19l-4.5 1.5z" />
    <path d="M13.2 8.1l3.3 3.3" {...strokeProps} strokeWidth={1.8} />
  </Svg>
);

export const Save: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path
      fillRule="evenodd"
      d="M4 3h12.6L21 7.4V20a2 2 0 01-2 2H5a2 2 0 01-2-2V4a1 1 0 011-1zm4.5 0v6h7V3h-7z"
    />
  </Svg>
);

export const Flame: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path d="M12.2 2s1.2 3.9-1.3 6.6c-2.1 2.3-4.3 4-4.3 7A5.9 5.9 0 0012.5 21a5.9 5.9 0 005.9-5.4c0-2-.7-3.6-1.9-5.5-.7 1.2-1.9 2-3.3 2.2.8-3.3.4-8.3-1-10.3z" />
  </Svg>
);

export const Trash2: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path d="M8.8 3h6.4l1 2.2h4.4v2.3H3.4V5.2h4.4l1-2.2z" />
    <path d="M6.6 9.5h10.8l-1.1 11a1.6 1.6 0 01-1.6 1.5H9.3a1.6 1.6 0 01-1.6-1.5l-1.1-11z" />
  </Svg>
);

export const BellRing: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path d="M12 2.5a6.2 6.2 0 00-6.2 6.2v3.4L3.6 16a1 1 0 00.9 1.4h15a1 1 0 00.9-1.4l-2.2-4V8.7A6.2 6.2 0 0012 2.5z" />
    <path d="M9.3 19.5a2.8 2.8 0 005.4 0h-5.4z" />
  </Svg>
);

export const Scissors: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <circle cx="6" cy="6.2" r="2.5" fill="none" stroke="currentColor" strokeWidth="1.9" />
    <circle cx="6" cy="17.8" r="2.5" fill="none" stroke="currentColor" strokeWidth="1.9" />
    <path d="M8.2 7.6L21 19M8.2 16.4L21 5" {...strokeProps} strokeWidth={1.9} />
  </Svg>
);

export const Ungroup: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path d="M3 3h6.5v2.4H5.4V9H3V3z" />
    <path d="M21 3v6h-2.4V5.4H14.5V3H21z" />
    <path d="M3 21v-6h2.4v3.6h4.1V21H3z" />
    <path d="M21 21h-6.5v-2.4h4.1V15H21v6z" />
  </Svg>
);

export const Coins: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <ellipse cx="12" cy="6.4" rx="8" ry="3.4" />
    <path d="M4 6.4v4.7c0 1.9 3.6 3.4 8 3.4s8-1.5 8-3.4V6.4c0 1.9-3.6 3.4-8 3.4S4 8.3 4 6.4z" />
    <path d="M4 13.4v4.2c0 1.9 3.6 3.4 8 3.4s8-1.5 8-3.4v-4.2c0 1.9-3.6 3.4-8 3.4s-8-1.5-8-3.4z" />
  </Svg>
);

export const ScanFace: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path d="M3 8V4.5A1.5 1.5 0 014.5 3H8v2.2H5.2V8H3z" />
    <path d="M21 8V4.5A1.5 1.5 0 0019.5 3H16v2.2h2.8V8H21z" />
    <path d="M3 16v3.5A1.5 1.5 0 004.5 21H8v-2.2H5.2V16H3z" />
    <path d="M21 16v3.5a1.5 1.5 0 01-1.5 1.5H16v-2.2h2.8V16H21z" />
    <circle cx="9.2" cy="11" r="1.15" />
    <circle cx="14.8" cy="11" r="1.15" />
    <path d="M9.6 14.6c.8.9 1.6 1.3 2.4 1.3s1.6-.4 2.4-1.3l1 1.2c-1.2 1.3-2.6 1.9-3.4 1.9s-2.2-.6-3.4-1.9l1-1.2z" />
  </Svg>
);

export const QrCode: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path fillRule="evenodd" d="M3 3h8v8H3V3zm2.2 2.2v3.6h3.6V5.2H5.2z" />
    <path fillRule="evenodd" d="M13 3h8v8h-8V3zm2.2 2.2v3.6h3.6V5.2h-3.6z" />
    <path fillRule="evenodd" d="M3 13h8v8H3v-8zm2.2 2.2v3.6h3.6v-3.6H5.2z" />
    <path d="M13 13h3.4v3.4H13V13zM17.6 17.6H21V21h-3.4v-3.4zM13 19.4h1.8v1.8H13v-1.8z" />
  </Svg>
);

export const Smartphone: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path fillRule="evenodd" d="M8 2h8a2 2 0 012 2v16a2 2 0 01-2 2H8a2 2 0 01-2-2V4a2 2 0 012-2zm3 17.2h2v1.4h-2v-1.4z" />
  </Svg>
);

export const Camera: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path
      fillRule="evenodd"
      d="M8.8 4.5l1-1.6h4.4l1 1.6H20a2.3 2.3 0 012.3 2.3v11.9A2.3 2.3 0 0120 21H4a2.3 2.3 0 01-2.3-2.3V6.8A2.3 2.3 0 014 4.5h4.8zM12 8.7a4.6 4.6 0 100 9.2 4.6 4.6 0 000-9.2z"
    />
    <circle cx="12" cy="13.3" r="1.7" />
  </Svg>
);

export const CameraOff: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path
      fillRule="evenodd"
      d="M8.8 4.5l1-1.6h4.4l1 1.6H20a2.3 2.3 0 012.3 2.3v11.9A2.3 2.3 0 0120 21H4a2.3 2.3 0 01-2.3-2.3V6.8A2.3 2.3 0 014 4.5h4.8zM12 8.7a4.6 4.6 0 100 9.2 4.6 4.6 0 000-9.2z"
    />
    <rect x="15.4" y="-2.5" width="3" height="30" rx="1" transform="rotate(45 12 12)" />
  </Svg>
);

export const Download: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path d="M11 3h2v9.2l3.6-3.6 1.6 1.6L12 15.6 5.8 10.2l1.6-1.6L11 12.2V3z" />
    <path d="M4 17.5h16V21H4v-3.5z" />
  </Svg>
);

export const MessageSquare: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path d="M4 3.5h16A2.5 2.5 0 0122.5 6v9a2.5 2.5 0 01-2.5 2.5H9.4L4.4 22V17.5A2.5 2.5 0 011.5 15V6A2.5 2.5 0 014 3.5z" />
  </Svg>
);

export const Maximize2: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path d="M3 3h7.5v2.7H6.4V10H3V3z" />
    <path d="M21 3v7h-3.4V5.7h-4.1V3H21z" />
    <path d="M3 21v-7h3.4v4.3h4.1V21H3z" />
    <path d="M21 21h-7.5v-2.7h4.1V14H21v7z" />
  </Svg>
);

export const Minimize2: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path d="M10.5 3v7.5H3v-3.4h4V3h3.5z" />
    <path d="M21 7.1V10.5h-7.5V3h3.4v4H21z" />
    <path d="M3 16.9v-3.4h7.5V21H7.1v-4H3z" />
    <path d="M13.5 13.5H21v3.4h-4V21h-3.5v-7.5z" />
  </Svg>
);

export const MoreVertical: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <circle cx="12" cy="5" r="1.9" />
    <circle cx="12" cy="12" r="1.9" />
    <circle cx="12" cy="19" r="1.9" />
  </Svg>
);

export const Send: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path d="M2.2 11.2L22 2.5l-7 19.5-2.8-8.2-10-2.6z" />
  </Svg>
);

export const Settings: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path
      fillRule="evenodd"
      d="M10.3 2h3.4l.6 2.6c.9.3 1.7.8 2.4 1.5l2.5-.9 1.7 2.9-2 1.8c.1.7.1 1.4 0 2.1l2 1.8-1.7 2.9-2.5-.9c-.7.7-1.5 1.2-2.4 1.5l-.6 2.6h-3.4l-.6-2.6a6.6 6.6 0 01-2.4-1.5l-2.5.9-1.7-2.9 2-1.8a6.4 6.4 0 010-2.1l-2-1.8 1.7-2.9 2.5.9c.7-.7 1.5-1.2 2.4-1.5l.6-2.6zM12 8.5a3.5 3.5 0 100 7 3.5 3.5 0 000-7z"
    />
  </Svg>
);

export const ChevronDown: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path d="M4.5 8.6l7.5 7.5 7.5-7.5-2.3-2.3L12 11.5 6.8 6.3 4.5 8.6z" />
  </Svg>
);

export const ChevronUp: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path d="M4.5 15.4l7.5-7.5 7.5 7.5-2.3 2.3L12 12.5l-5.2 5.2-2.3-2.3z" />
  </Svg>
);

export const WifiOff: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path d="M12 17.2l2.4 2.4-2.4 2.4-2.4-2.4 2.4-2.4z" />
    <path d="M5.5 13.4l2.1 2.1a6.4 6.4 0 018.8 0l2.1-2.1a9.4 9.4 0 00-13.1 0z" opacity="0.65" />
    <path d="M2 9.3l2.1 2.1a11 11 0 014.4-2.6L12 11.5l2.5-2.7a11 11 0 012.8 1.4l2.5-4A13.5 13.5 0 002 9.3z" opacity="0.4" />
  </Svg>
);

export const AlertCircle: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path
      fillRule="evenodd"
      d="M12 2a10 10 0 100 20 10 10 0 000-20zM11 6.6h2v7h-2v-7zm0 9.6h2v2h-2v-2z"
    />
  </Svg>
);

export const AlertTriangle: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path
      fillRule="evenodd"
      d="M12 2.4l10.8 18.4a1.2 1.2 0 01-1 1.8H2.2a1.2 1.2 0 01-1-1.8L12 2.4zM11 9h2v5h-2V9zm0 7.4h2v2h-2v-2z"
    />
  </Svg>
);
