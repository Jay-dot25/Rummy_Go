/**
 * Dekko bespoke icon set.
 *
 * Single-weight stroke system drawn for the Dekko table UI.
 * Clean geometric 2px strokes on a 24px grid (fill="none", stroke="currentColor",
 * round caps/joins) tuned to stay razor-sharp at 12-20px.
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
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    focusable="false"
    {...props}
  >
    {children}
  </svg>
);

export const X: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <line x1="6" y1="6" x2="18" y2="18" />
    <line x1="18" y1="6" x2="6" y2="18" />
  </Svg>
);

export const Check: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path d="M4 12.5l5.5 5.5L20 6.5" />
  </Svg>
);

export const CheckCircle2: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="9.2" />
    <path d="M8.4 12.4l2.6 2.6 4.9-5.6" />
  </Svg>
);

export const XCircle: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="9.2" />
    <path d="M9.2 9.2l5.6 5.6M14.8 9.2l-5.6 5.6" />
  </Svg>
);

export const Trophy: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path d="M8 21h8" />
    <path d="M12 17v4" />
    <path d="M7 4h10v5a5 5 0 0 1-10 0V4z" />
    <path d="M7 6H4a1 1 0 0 0-1 1c0 2.5 1.8 4.5 4 4.5" />
    <path d="M17 6h3a1 1 0 0 1 1 1c0 2.5-1.8 4.5-4 4.5" />
  </Svg>
);

export const Award: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <circle cx="12" cy="9" r="6.2" />
    <path d="M8.8 13.9L6.5 21l5.5-2.6 5.5 2.6-2.3-7.1" />
  </Svg>
);

export const Crown: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path d="M4 17.5L2.8 8l5.7 4L12 5l3.5 7 5.7-4L20 17.5H4z" />
    <path d="M5 21h14" />
  </Svg>
);

export const Star: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path d="M12 3l2.7 5.8 6.3.7-4.7 4.3 1.3 6.2L12 17.7 6.4 20l1.3-6.2L3 9.5l6.3-.7L12 3z" />
  </Svg>
);

export const ArrowRight: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <line x1="4" y1="12" x2="20" y2="12" />
    <path d="M14.5 6L20 12l-5.5 6" />
  </Svg>
);

export const ArrowLeft: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <line x1="20" y1="12" x2="4" y2="12" />
    <path d="M9.5 6L4 12l5.5 6" />
  </Svg>
);

export const ArrowUpDown: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path d="M8 4v16" />
    <path d="M4.5 8L8 4l3.5 4" />
    <path d="M16 20V4" />
    <path d="M12.5 16L16 20l3.5-4" />
  </Svg>
);

export const Plus: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <line x1="12" y1="5" x2="12" y2="19" />
    <line x1="5" y1="12" x2="19" y2="12" />
  </Svg>
);

export const RefreshCw: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <polyline points="23 4 23 10 17 10" />
    <polyline points="1 20 1 14 7 14" />
    <path d="M3.5 9a9 9 0 0 1 14.9-3.4L23 10" />
    <path d="M1 14l4.6 4.4A9 9 0 0 0 20.5 15" />
  </Svg>
);

export const RotateCw: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <polyline points="23 4 23 10 17 10" />
    <path d="M20.5 15a9 9 0 1 1-2.1-9.4L23 10" />
  </Svg>
);

export const RotateCcw: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <polyline points="1 4 1 10 7 10" />
    <path d="M3.5 15a9 9 0 1 0 2.1-9.4L1 10" />
  </Svg>
);

export const Loader2: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path d="M21 12a9 9 0 1 1-9-9" />
  </Svg>
);

export const Clock: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3.2 2" />
  </Svg>
);

export const Lock: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <rect x="4.5" y="10.5" width="15" height="10" rx="2" />
    <path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" />
  </Svg>
);

export const Unlock: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <rect x="4.5" y="10.5" width="15" height="10" rx="2" />
    <path d="M8 10.5V7.5a4 4 0 0 1 7.7-1.5" />
  </Svg>
);

export const Shield: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path d="M12 3l7.5 3v5.5c0 4.8-3.2 8.4-7.5 10.5-4.3-2.1-7.5-5.7-7.5-10.5V6L12 3z" />
  </Svg>
);

export const ShieldCheck: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path d="M12 3l7.5 3v5.5c0 4.8-3.2 8.4-7.5 10.5-4.3-2.1-7.5-5.7-7.5-10.5V6L12 3z" />
    <path d="M9.3 12l2 2 3.6-4.2" />
  </Svg>
);

export const ShieldAlert: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path d="M12 3l7.5 3v5.5c0 4.8-3.2 8.4-7.5 10.5-4.3-2.1-7.5-5.7-7.5-10.5V6L12 3z" />
    <path d="M12 9.5v4" />
    <path d="M12 16.5h.01" />
  </Svg>
);

export const Video: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <rect x="2.5" y="6.5" width="13" height="11" rx="2" />
    <path d="M15.5 10.2l6-3v9.6l-6-3" />
  </Svg>
);

export const VideoOff: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <rect x="2.5" y="6.5" width="13" height="11" rx="2" />
    <path d="M15.5 10.2l6-3v9.6l-6-3" />
    <line x1="3.5" y1="3.5" x2="20.5" y2="20.5" />
  </Svg>
);

export const Mic: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <rect x="9" y="2.5" width="6" height="12" rx="3" />
    <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0" />
    <line x1="12" y1="18" x2="12" y2="21.5" />
  </Svg>
);

export const MicOff: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <rect x="9" y="2.5" width="6" height="12" rx="3" />
    <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0" />
    <line x1="12" y1="18" x2="12" y2="21.5" />
    <line x1="4.5" y1="4.5" x2="19.5" y2="19.5" />
  </Svg>
);

export const Volume2: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path d="M11 5.5L6.5 9H3v6h3.5L11 18.5v-13z" />
    <path d="M15 9.5a4 4 0 0 1 0 5" />
    <path d="M18 6.8a8 8 0 0 1 0 10.4" />
  </Svg>
);

export const VolumeX: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path d="M11 5.5L6.5 9H3v6h3.5L11 18.5v-13z" />
    <line x1="16" y1="9.5" x2="21" y2="14.5" />
    <line x1="21" y1="9.5" x2="16" y2="14.5" />
  </Svg>
);

export const User: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
    <circle cx="12" cy="7" r="4" />
  </Svg>
);

export const Users: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path d="M17 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
    <circle cx="9.5" cy="7" r="4" />
    <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
    <path d="M15.5 3.13a4 4 0 0 1 0 7.75" />
  </Svg>
);

export const UserPlus: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
    <circle cx="9" cy="7" r="4" />
    <line x1="19.5" y1="8.5" x2="19.5" y2="14.5" />
    <line x1="22.5" y1="11.5" x2="16.5" y2="11.5" />
  </Svg>
);

export const UserCheck: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
    <circle cx="9" cy="7" r="4" />
    <path d="M16.5 11l2 2 4-4.5" />
  </Svg>
);

export const LogOut: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
    <polyline points="16 17 21 12 16 7" />
    <line x1="21" y1="12" x2="9" y2="12" />
  </Svg>
);

export const Home: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path d="M3 9.5l9-7 9 7V20a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
    <polyline points="9 22 9 12 15 12 15 22" />
  </Svg>
);

export const BookOpen: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
    <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
  </Svg>
);

export const History: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <polyline points="1 4 1 10 7 10" />
    <path d="M3.5 15a9 9 0 1 0 2.1-9.4L1 10" />
    <path d="M12 7.5V12l3 2" />
  </Svg>
);

export const HelpCircle: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="9.2" />
    <path d="M9.3 9.3a2.7 2.7 0 0 1 5.3.8c0 1.7-2.6 2-2.6 3.5" />
    <path d="M12 17h.01" />
  </Svg>
);

export const Search: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <circle cx="11" cy="11" r="6.5" />
    <line x1="20.5" y1="20.5" x2="16" y2="16" />
  </Svg>
);

export const KeyRound: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <circle cx="7.5" cy="15.5" r="4.5" />
    <path d="M11 12L21 2" />
    <path d="M15.5 7.5l3 3" />
  </Svg>
);

export const Layers: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path d="M12 2L2 7l10 5 10-5-10-5z" />
    <path d="M2 12l10 5 10-5" />
    <path d="M2 17l10 5 10-5" />
  </Svg>
);

export const Copy: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <rect x="9" y="9" width="13" height="13" rx="2" />
    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
  </Svg>
);

export const Play: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path d="M7 4.5L20 12L7 19.5z" />
  </Svg>
);

export const Share2: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <circle cx="18" cy="5" r="3" />
    <circle cx="6" cy="12" r="3" />
    <circle cx="18" cy="19" r="3" />
    <line x1="8.6" y1="13.5" x2="15.4" y2="17.5" />
    <line x1="15.4" y1="6.5" x2="8.6" y2="10.5" />
  </Svg>
);

export const Eye: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12z" />
    <circle cx="12" cy="12" r="3" />
  </Svg>
);

export const EyeOff: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
    <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
    <path d="M14.12 14.12A3 3 0 1 1 9.88 9.88" />
    <line x1="2" y1="2" x2="22" y2="22" />
  </Svg>
);

export const Globe: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="9.2" />
    <line x1="2.8" y1="12" x2="21.2" y2="12" />
    <path d="M12 2.8a15.3 15.3 0 0 1 4 9.2 15.3 15.3 0 0 1-4 9.2 15.3 15.3 0 0 1-4-9.2 15.3 15.3 0 0 1 4-9.2z" />
  </Svg>
);

export const BarChart3: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path d="M6 20V10" />
    <path d="M12 20V4" />
    <path d="M18 20v-7" />
  </Svg>
);

export const Edit3: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path d="M12 20h9" />
    <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L9 17l-4 1 1-4L16.5 3.5z" />
  </Svg>
);

export const Save: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" />
    <polyline points="17 21 17 13 7 13 7 21" />
    <polyline points="7 3 7 8 15 8" />
  </Svg>
);

export const Flame: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.07-2.14-.22-4.05 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.15.43-2.29 1-3a2.5 2.5 0 0 0 2.5 2.5z" />
  </Svg>
);

export const Trash2: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <polyline points="3 6 5 6 21 6" />
    <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
    <line x1="10" y1="11" x2="10" y2="17" />
    <line x1="14" y1="11" x2="14" y2="17" />
  </Svg>
);

export const BellRing: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
    <path d="M13.7 21a2 2 0 0 1-3.4 0" />
    <path d="M4.1 4.1a9.5 9.5 0 0 0-1.6 6" />
    <path d="M19.9 4.1a9.5 9.5 0 0 1 1.6 6" />
  </Svg>
);

export const Scissors: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <circle cx="6" cy="6" r="3" />
    <circle cx="6" cy="18" r="3" />
    <line x1="20" y1="4" x2="8.12" y2="15.88" />
    <line x1="14.47" y1="14.48" x2="20" y2="20" />
    <line x1="8.12" y1="8.12" x2="12" y2="12" />
  </Svg>
);

export const Ungroup: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <rect x="9" y="9" width="6" height="6" rx="1" />
    <path d="M4 4h4M4 4v4" />
    <path d="M20 4h-4M20 4v4" />
    <path d="M4 20h4M4 20v-4" />
    <path d="M20 20h-4M20 20v-4" />
  </Svg>
);

export const Coins: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <ellipse cx="12" cy="6.5" rx="8" ry="3" />
    <path d="M4 6.5V12c0 1.66 3.6 3 8 3s8-1.34 8-3V6.5" />
    <path d="M4 12v5.5C4 19.16 7.6 20.5 12 20.5s8-1.34 8-3V12" />
  </Svg>
);

export const ScanFace: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path d="M4 8V6a2 2 0 0 1 2-2h2" />
    <path d="M16 4h2a2 2 0 0 1 2 2v2" />
    <path d="M20 16v2a2 2 0 0 1-2 2h-2" />
    <path d="M8 20H6a2 2 0 0 1-2-2v-2" />
    <circle cx="9" cy="10.5" r="0.5" />
    <circle cx="15" cy="10.5" r="0.5" />
    <path d="M9.5 15a4.2 4.2 0 0 0 5 0" />
  </Svg>
);

export const QrCode: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <rect x="3.5" y="3.5" width="6.5" height="6.5" rx="1" />
    <rect x="14" y="3.5" width="6.5" height="6.5" rx="1" />
    <rect x="3.5" y="14" width="6.5" height="6.5" rx="1" />
    <rect x="14" y="14" width="2.6" height="2.6" rx="0.4" />
    <rect x="17.9" y="14" width="2.6" height="2.6" rx="0.4" />
    <rect x="14" y="17.9" width="2.6" height="2.6" rx="0.4" />
    <rect x="17.9" y="17.9" width="2.6" height="2.6" rx="0.4" />
  </Svg>
);

export const Smartphone: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <rect x="7" y="2.5" width="10" height="19" rx="2.5" />
    <line x1="11" y1="18.5" x2="13" y2="18.5" />
  </Svg>
);

export const Camera: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
    <circle cx="12" cy="13" r="4" />
  </Svg>
);

export const CameraOff: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
    <circle cx="12" cy="13" r="4" />
    <line x1="3" y1="3" x2="21" y2="21" />
  </Svg>
);

export const Download: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <polyline points="7 10 12 15 17 10" />
    <line x1="12" y1="15" x2="12" y2="3" />
  </Svg>
);

export const MessageSquare: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
  </Svg>
);

export const Maximize2: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <polyline points="15 3 21 3 21 9" />
    <polyline points="9 21 3 21 3 15" />
    <line x1="21" y1="3" x2="14" y2="10" />
    <line x1="3" y1="21" x2="10" y2="14" />
  </Svg>
);

export const Minimize2: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <polyline points="4 14 10 14 10 20" />
    <polyline points="20 10 14 10 14 4" />
    <line x1="14" y1="10" x2="21" y2="3" />
    <line x1="3" y1="21" x2="10" y2="14" />
  </Svg>
);

export const MoreVertical: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <circle cx="12" cy="5" r="1.15" fill="currentColor" stroke="none" />
    <circle cx="12" cy="12" r="1.15" fill="currentColor" stroke="none" />
    <circle cx="12" cy="19" r="1.15" fill="currentColor" stroke="none" />
  </Svg>
);

export const Send: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <line x1="22" y1="2" x2="11" y2="13" />
    <path d="M22 2L15 22 11 13 2 9 22 2z" />
  </Svg>
);

export const Settings: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="3.2" />
    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
  </Svg>
);

export const ChevronDown: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <polyline points="6 9 12 15 18 9" />
  </Svg>
);

export const ChevronUp: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <polyline points="18 15 12 9 6 15" />
  </Svg>
);

export const WifiOff: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <line x1="2" y1="2" x2="22" y2="22" />
    <path d="M8.5 16.4a5 5 0 0 1 7 0" />
    <path d="M5 12.9a11 11 0 0 1 4.6-2.4" />
    <path d="M12.7 10.3a11 11 0 0 1 6.3 2.6" />
    <path d="M2.4 9.4a16 16 0 0 1 4.5-2.8" />
    <path d="M11.4 6.4a16.2 16.2 0 0 1 10.2 3" />
    <line x1="12" y1="20" x2="12.01" y2="20" />
  </Svg>
);

export const AlertCircle: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="9.2" />
    <line x1="12" y1="8" x2="12" y2="13" />
    <line x1="12" y1="16.5" x2="12.01" y2="16.5" />
  </Svg>
);

export const AlertTriangle: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />
    <line x1="12" y1="9" x2="12" y2="13.5" />
    <line x1="12" y1="16.8" x2="12.01" y2="16.8" />
  </Svg>
);
