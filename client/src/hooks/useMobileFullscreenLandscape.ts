"use client";

import { useCallback, useEffect, useRef, useState } from "react";

interface LockableScreenOrientation extends ScreenOrientation {
  lock?: (
    orientation:
      | "landscape"
      | "landscape-primary"
      | "landscape-secondary"
      | "any"
  ) => Promise<void>;
}

interface FullscreenDocument extends Document {
  webkitFullscreenElement?: Element | null;
}

interface FullscreenElement extends HTMLElement {
  webkitRequestFullscreen?: () => Promise<void> | void;
}

const MOBILE_UA_REGEX =
  /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i;

export function detectMobileUserAgent(): boolean {
  if (typeof navigator === "undefined") return false;
  return MOBILE_UA_REGEX.test(navigator.userAgent || "");
}

export async function requestFullscreenAndLandscape(): Promise<{
  fullscreenOk: boolean;
  orientationOk: boolean;
}> {
  let fullscreenOk = false;
  let orientationOk = false;

  if (typeof document !== "undefined") {
    try {
      const doc = document as FullscreenDocument;
      const rootEl = document.documentElement as FullscreenElement;
      const alreadyFullscreen = Boolean(
        doc.fullscreenElement || doc.webkitFullscreenElement
      );

      if (alreadyFullscreen) {
        fullscreenOk = true;
      } else if (typeof rootEl.requestFullscreen === "function") {
        await rootEl.requestFullscreen();
        fullscreenOk = true;
      } else if (typeof rootEl.webkitRequestFullscreen === "function") {
        await Promise.resolve(rootEl.webkitRequestFullscreen());
        fullscreenOk = true;
      }
    } catch {
      // Fullscreen may be unavailable or rejected (e.g. iOS Safari) — continue gracefully
    }
  }

  if (typeof window !== "undefined") {
    try {
      const orientation = window.screen?.orientation as
        | LockableScreenOrientation
        | undefined;
      if (orientation && typeof orientation.lock === "function") {
        await orientation.lock("landscape");
        orientationOk = true;
      }
    } catch {
      // Screen orientation lock is unsupported or blocked — continue gracefully
    }
  }

  return { fullscreenOk, orientationOk };
}

export interface MobileFullscreenOptions {
  /**
   * When true, automatically attempts requestFullscreen() + screen.orientation.lock("landscape")
   * on the first user tap/interaction on mobile devices.
   */
  autoTriggerOnFirstGesture?: boolean;
}

export function useMobileFullscreenLandscape(
  options: MobileFullscreenOptions = {}
) {
  const { autoTriggerOnFirstGesture = false } = options;

  const [isMobileUserAgent, setIsMobileUserAgent] = useState(false);
  const [isCompactLandscape, setIsCompactLandscape] = useState(false);
  const [isPortrait, setIsPortrait] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const attemptedAutoGestureRef = useRef(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const updateViewportFlags = () => {
      const uaMobile = detectMobileUserAgent();
      const coarseSmall =
        window.matchMedia("(pointer: coarse)").matches &&
        Math.min(window.innerWidth, window.innerHeight) <= 520;
      const compactLand = window.matchMedia(
        "(orientation: landscape) and (max-height: 520px)"
      ).matches;
      const portrait = window.innerHeight > window.innerWidth;
      const doc = document as FullscreenDocument;

      setIsMobileUserAgent(uaMobile || coarseSmall);
      setIsCompactLandscape(compactLand);
      setIsPortrait(portrait);
      setIsFullscreen(
        Boolean(doc.fullscreenElement || doc.webkitFullscreenElement)
      );
    };

    updateViewportFlags();

    const mqLandscape = window.matchMedia(
      "(orientation: landscape) and (max-height: 520px)"
    );
    const handleFsChange = () => updateViewportFlags();

    window.addEventListener("resize", updateViewportFlags);
    window.addEventListener("orientationchange", updateViewportFlags);
    document.addEventListener("fullscreenchange", handleFsChange);
    document.addEventListener("webkitfullscreenchange", handleFsChange);
    mqLandscape.addEventListener?.("change", updateViewportFlags);

    return () => {
      window.removeEventListener("resize", updateViewportFlags);
      window.removeEventListener("orientationchange", updateViewportFlags);
      document.removeEventListener("fullscreenchange", handleFsChange);
      document.removeEventListener("webkitfullscreenchange", handleFsChange);
      mqLandscape.removeEventListener?.("change", updateViewportFlags);
    };
  }, []);

  const triggerFullscreenAndLandscape = useCallback(async () => {
    const result = await requestFullscreenAndLandscape();
    if (result.fullscreenOk) {
      setIsFullscreen(true);
    }
    return result;
  }, []);

  // Automatically request Fullscreen + Landscape Lock on first mobile tap/gesture
  useEffect(() => {
    if (!autoTriggerOnFirstGesture || !isMobileUserAgent) return;
    if (attemptedAutoGestureRef.current || isFullscreen) return;

    const handleFirstInteraction = () => {
      if (attemptedAutoGestureRef.current) return;
      attemptedAutoGestureRef.current = true;
      window.removeEventListener("pointerdown", handleFirstInteraction, true);
      window.removeEventListener("touchstart", handleFirstInteraction, true);
      window.removeEventListener("click", handleFirstInteraction, true);
      void triggerFullscreenAndLandscape();
    };

    window.addEventListener("pointerdown", handleFirstInteraction, {
      capture: true,
      passive: true,
    });
    window.addEventListener("touchstart", handleFirstInteraction, {
      capture: true,
      passive: true,
    });
    window.addEventListener("click", handleFirstInteraction, {
      capture: true,
      passive: true,
    });

    return () => {
      window.removeEventListener("pointerdown", handleFirstInteraction, true);
      window.removeEventListener("touchstart", handleFirstInteraction, true);
      window.removeEventListener("click", handleFirstInteraction, true);
    };
  }, [autoTriggerOnFirstGesture, isMobileUserAgent, isFullscreen, triggerFullscreenAndLandscape]);

  const isMobileGameplay = isCompactLandscape || isMobileUserAgent;
  const isMobilePortrait = isMobileUserAgent && isPortrait;

  return {
    isMobileDevice: isMobileUserAgent,
    isCompactLandscape,
    isMobileGameplay,
    isMobilePortrait,
    isFullscreen,
    triggerFullscreenAndLandscape,
  };
}
