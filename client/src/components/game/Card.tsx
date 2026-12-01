"use client";

import { motion } from "framer-motion";
import React from "react";
import { Card as CardType, Suit } from "../../types";

interface CardProps {
  card?: CardType;
  faceDown?: boolean;
  isSelected?: boolean;
  isDragging?: boolean;
  onClick?: () => void;
  size?: "xs" | "sm" | "hand" | "deck" | "md" | "lg";
  className?: string;
  disabled?: boolean;
  dealDelay?: number;
}

const SUIT_SYMBOLS: Record<Suit, string> = {
  HEARTS: "♥",
  DIAMONDS: "♦",
  CLUBS: "♣",
  SPADES: "♠",
  JOKER: "",
};

const SUIT_COLORS: Record<Suit, string> = {
  HEARTS: "text-[#B91C1C]",
  DIAMONDS: "text-[#B91C1C]",
  CLUBS: "text-[#111827]",
  SPADES: "text-[#111827]",
  JOKER: "text-brass-bright",
};

const StarGlyph: React.FC<{ className?: string }> = ({ className = "w-3 h-3" }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M12 2.6l2.9 5.9 6.5.95-4.7 4.58 1.1 6.47L12 17.9l-5.8 3.1 1.1-6.47-4.7-4.58 6.5-.95L12 2.6z" />
  </svg>
);

const RoyalCrownSvg: React.FC<{ className?: string }> = ({ className = "w-4 h-4" }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M3 17.5h18v2.25a.75.75 0 0 1-.75.75H3.75a.75.75 0 0 1-.75-.75V17.5Zm.6-2.25L2.25 7.7a.75.75 0 0 1 1.24-.69L7.6 10.7l3.78-5.4a.75.75 0 0 1 1.24 0l3.78 5.4 4.11-3.69a.75.75 0 0 1 1.24.69l-1.35 7.55H3.6Z" />
  </svg>
);

export const Card: React.FC<CardProps> = ({
  card,
  faceDown = false,
  isSelected = false,
  isDragging = false,
  onClick,
  size = "md",
  className = "",
  disabled = false,
  dealDelay,
}) => {
  const sizeClasses = {
    xs: "w-7 h-10 sm:w-8 sm:h-11 text-[8px] sm:text-[9px] p-0.5 rounded-md",
    sm: "w-10 h-14 sm:w-11 sm:h-16 text-[10px] sm:text-[11px] p-0.5 sm:p-1 rounded-lg",
    hand: "w-[var(--cw,54px)] h-[var(--ch,78px)] text-[10px] sm:text-xs xl:text-sm mobile-landscape:text-[9px] p-0.5 sm:p-1 mobile-landscape:p-0.5 rounded-lg",
    deck: "w-[var(--pw,72px)] h-[calc(var(--pw,72px)*1.42)] text-[11px] sm:text-sm mobile-landscape:text-[10px] p-1 sm:p-1.5 mobile-landscape:p-0.5 rounded-lg",
    md: "w-14 h-20 sm:w-16 sm:h-24 text-xs sm:text-sm p-1 rounded-lg",
    lg: "w-20 h-28 sm:w-24 sm:h-36 text-base p-1.5 rounded-xl",
  }[size];

  const isMini = size === "xs";
  const isCompact = size === "xs" || size === "sm" || size === "hand";

  // Ornate RummyGo Filigree Card Back (Royal Navy & Gold)
  if (faceDown || !card) {
    return (
      <motion.div
        whileHover={!disabled ? { y: -3 } : undefined}
        whileTap={!disabled ? { scale: 0.96 } : undefined}
        transition={{ type: "spring", stiffness: 420, damping: 28 }}
        onClick={!disabled ? onClick : undefined}
        className={`${sizeClasses} ${className} card-back relative flex items-center justify-center cursor-pointer select-none overflow-hidden`}
      >
        {/* Subtle Gold Corner Filigree Diamonds */}
        {!isMini && (
          <>
            <span className="pointer-events-none absolute top-1 left-1 text-[6px] text-brass-bright/75 leading-none">
              ◆
            </span>
            <span className="pointer-events-none absolute top-1 right-1 text-[6px] text-brass-bright/75 leading-none">
              ◆
            </span>
            <span className="pointer-events-none absolute bottom-1 left-1 text-[6px] text-brass-bright/75 leading-none">
              ◆
            </span>
            <span className="pointer-events-none absolute bottom-1 right-1 text-[6px] text-brass-bright/75 leading-none">
              ◆
            </span>
          </>
        )}

        <div className="flex flex-col items-center justify-center gap-0.5 text-center pointer-events-none px-1 py-1 rounded-md border border-brass-deep/35 bg-[#0b132a]/65">
          <RoyalCrownSvg
            className={
              isMini
                ? "w-2.5 h-2.5 text-brass-bright"
                : "w-3.5 h-3.5 sm:w-4 sm:h-4 mobile-landscape:w-3 mobile-landscape:h-3 text-brass-bright "
            }
          />
          {!isMini && (
            <span className="font-display text-brass-bright/95 font-bold text-[6px] sm:text-[7px] tracking-[0.12em] leading-none">
              RummyGo
            </span>
          )}
        </div>
      </motion.div>
    );
  }

  const suitSymbol = SUIT_SYMBOLS[card.suit];
  const suitColor = SUIT_COLORS[card.suit];
  const isDealingIn = typeof dealDelay === "number";

  return (
    <motion.div
      layout={!isDealingIn && !isMini}
      initial={
        isMini
          ? false
          : isDealingIn
          ? { opacity: 0, y: -34, scale: 0.78, rotate: -7 }
          : { opacity: 0, y: -10, scale: 0.94 }
      }
      animate={{
        opacity: isDragging ? 0.45 : 1,
        y: isSelected ? -10 : 0,
        scale: isDragging ? 1.04 : 1,
        rotate: 0,
      }}
      exit={isMini ? undefined : { opacity: 0, y: -12, scale: 0.9 }}
      whileHover={!disabled && !isSelected && !isDragging && !isMini ? { y: -5 } : undefined}
      transition={
        isDealingIn
          ? {
              type: "spring",
              stiffness: 340,
              damping: 25,
              delay: dealDelay,
            }
          : { type: "spring", stiffness: 420, damping: 28 }
      }
      onClick={!disabled ? onClick : undefined}
      className={`
        ${sizeClasses}
        ${className}
        card-royal-face relative select-none cursor-pointer
        border transition-shadow duration-200
        ${
          isSelected
            ? "border-brass-bright ring-2 sm:ring-[3px] ring-brass/25 z-20 shadow-[0_10px_22px_rgba(0,0,0,0.45)]"
            : card.isPrintedJoker || card.isWildJoker
            ? "border-brass-deep/80 hover:shadow-xl"
            : "border-[#d9ccb2] hover:shadow-xl"
        }
        ${isDragging ? "ring-2 ring-sage border-sage" : ""}
        ${disabled ? "cursor-default" : ""}
        overflow-hidden flex flex-col justify-between
      `}
    >
      {/* Subtle Gilded Inner Frame */}
      {!isMini && (
        <div
          className={`pointer-events-none absolute inset-[2px] rounded-[6px] border ${
            card.isPrintedJoker || card.isWildJoker
              ? "border-brass-deep/55"
              : "border-[#c7a85d]/22"
          }`}
        />
      )}

      {/* Top Left Rank & Suit */}
      <div
        className={`relative z-10 flex flex-col items-center leading-none ${suitColor} font-black tracking-tight w-fit ${
          card.isPrintedJoker && !isMini ? "text-[9px] sm:text-[10px] xl:text-xs" : ""
        }`}
      >
        <span>{card.isPrintedJoker ? "JK" : card.rank}</span>
        {!card.isPrintedJoker ? (
          <span
            className={`${
              isMini
                ? "text-[9px]"
                : isCompact
                ? "text-xs sm:text-sm xl:text-base"
                : "text-sm sm:text-lg"
            } leading-none`}
          >
            {suitSymbol}
          </span>
        ) : (
          !isMini &&
          !isCompact && (
            <StarGlyph className="w-2.5 h-2.5 sm:w-3 sm:h-3 leading-none mt-[1px]" />
          )
        )}
      </div>

      {/* Center Emblem / Watermark Pip */}
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
        {card.isPrintedJoker ? (
          <div className="flex flex-col items-center justify-center">
            <div
              className={`rounded-full bg-[#1A2438] border border-brass-deep shadow-md flex items-center justify-center ${
                isMini
                  ? "w-4 h-4"
                  : isCompact
                  ? "w-5 h-5 sm:w-6 sm:h-6 xl:w-7 xl:h-7"
                  : "w-7 h-7 sm:w-9 sm:h-9"
              }`}
            >
              <RoyalCrownSvg
                className={`${
                  isMini
                    ? "w-2.5 h-2.5"
                    : isCompact
                    ? "w-3 h-3 sm:w-3.5 sm:h-3.5 xl:w-4 xl:h-4"
                    : "w-4 h-4 sm:w-5 sm:h-5"
                } text-brass-bright`}
              />
            </div>
            {!isMini && (
              <div className="mt-0.5 text-[5px] sm:text-[6.5px] font-black text-brass-bright tracking-[0.14em] uppercase leading-none">
                JOKER
              </div>
            )}
          </div>
        ) : (
          <span
            className={`${
              isMini
                ? "text-xs opacity-20"
                : isCompact
                ? "text-lg sm:text-2xl xl:text-[26px] opacity-[0.18]"
                : "text-2xl sm:text-3xl opacity-[0.18]"
            } ${suitColor}`}
          >
            {suitSymbol}
          </span>
        )}
      </div>

      {/* Wild Joker Ornate Gold Crown Ribbon */}
      {card.isWildJoker && !card.isPrintedJoker && (
        <div
          className={`absolute top-0 right-0 z-10 bg-brass text-[#111827] font-black rounded-bl-md shadow flex items-center gap-0.5 leading-none ${
            isMini
              ? "px-0.5 py-[1px] text-[6px]"
              : "px-1 py-0.5 text-[7px] sm:text-[8px] mobile-landscape:text-[7px]"
          }`}
        >
          <RoyalCrownSvg className={isMini ? "w-2 h-2" : "w-2.5 h-2.5"} />
          {!isMini && (
            <>
              <span className="sm:hidden mobile-landscape:inline">J</span>
              <span className="hidden sm:inline mobile-landscape:hidden">WILD</span>
            </>
          )}
        </div>
      )}

      {/* Bottom Right Inverted Rank & Suit (hidden on xs mini cards for crispness) */}
      {!isMini && (
        <div
          className={`relative z-10 flex flex-col items-center leading-none ${suitColor} font-black tracking-tight rotate-180 self-end w-fit ${
            card.isPrintedJoker ? "text-[9px] sm:text-[10px] xl:text-xs" : ""
          }`}
        >
          <span>{card.isPrintedJoker ? "JK" : card.rank}</span>
          {!card.isPrintedJoker ? (
            <span
              className={`${
                isCompact ? "text-xs sm:text-sm xl:text-base" : "text-sm sm:text-lg"
              } leading-none`}
            >
              {suitSymbol}
            </span>
          ) : (
            !isCompact && (
              <StarGlyph className="w-2.5 h-2.5 sm:w-3 sm:h-3 leading-none mt-[1px]" />
            )
          )}
        </div>
      )}
    </motion.div>
  );
};
