import React from "react";

/**
 * BrandMark: the bespoke RummyGo mark: two bound cards with a star pip.
 * Not a card suit glyph and not a stock icon.
 */
export const BrandMark: React.FC<{ className?: string }> = ({
  className = "h-6 w-8",
}) => (
  <svg viewBox="0 0 34 24" className={className} fill="none" aria-hidden="true">
    <rect x="1.5" y="3" width="15" height="19" rx="2.2" stroke="#C8A24E" strokeWidth="1.8" />
    <rect x="10.5" y="1.5" width="22" height="19" rx="2.2" fill="#143222" stroke="#C8A24E" strokeWidth="1.8" />
    <path
      d="M21.5 7.2l1.15 2.33 2.57.38-1.86 1.81.44 2.56-2.3-1.2-2.29 1.2.44-2.56-1.86-1.81 2.57-.38 1.15-2.33z"
      fill="#DCC07A"
    />
  </svg>
);

export default BrandMark;
