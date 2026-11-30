"use client";

import type { FaceLandmarker } from "@mediapipe/tasks-vision";
import { useEffect, useRef, useState } from "react";
import {
  PokerFaceSmoother,
  PokerFaceVibe,
} from "../lib/pokerFace";

const WASM_BASE_URL =
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision/wasm";
const FACE_LANDMARKER_MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/latest/face_landmarker.task";

const DETECTION_INTERVAL_MS = 330; // ~3 FPS to keep CPU & battery usage minimal

export type PokerFaceMeterStatus =
  | "idle"
  | "loading"
  | "active"
  | "paused"
  | "unavailable";

export interface UsePokerFaceMeterOptions {
  /** Local player's live <video> element */
  videoElement: HTMLVideoElement | null;
  /** Settings toggle (default: true) */
  enabled: boolean;
  /** Whether the local player's camera stream is currently active */
  isCameraActive: boolean;
  /** Callback fired ONLY when smoothed vibe changes (or clears to null) */
  onVibeChange?: (vibe: PokerFaceVibe | null, confidence: number) => void;
}

export interface UsePokerFaceMeterResult {
  vibe: PokerFaceVibe | null;
  confidence: number;
  status: PokerFaceMeterStatus;
}

// Module-level lazy singleton so FaceLandmarker WASM + model load once per browser tab
let sharedLandmarkerPromise: Promise<FaceLandmarker | null> | null = null;
let sharedLoadFailed = false;

async function getSharedFaceLandmarker(): Promise<FaceLandmarker | null> {
  if (typeof window === "undefined" || sharedLoadFailed) {
    return null;
  }
  if (sharedLandmarkerPromise) {
    return sharedLandmarkerPromise;
  }

  sharedLandmarkerPromise = (async () => {
    try {
      const visionModule = await import("@mediapipe/tasks-vision");
      const { FilesetResolver, FaceLandmarker } = visionModule;
      const vision = await FilesetResolver.forVisionTasks(WASM_BASE_URL);

      try {
        return await FaceLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: FACE_LANDMARKER_MODEL_URL,
            delegate: "GPU",
          },
          runningMode: "VIDEO",
          numFaces: 1,
          outputFaceBlendshapes: true,
        });
      } catch {
        // Graceful fallback to CPU delegate if WebGL / GPU context is unavailable
        return await FaceLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: FACE_LANDMARKER_MODEL_URL,
            delegate: "CPU",
          },
          runningMode: "VIDEO",
          numFaces: 1,
          outputFaceBlendshapes: true,
        });
      }
    } catch {
      // Fail gracefully without console spam when WASM/WebGL/CDN is blocked or offline
      sharedLoadFailed = true;
      sharedLandmarkerPromise = null;
      return null;
    }
  })();

  return sharedLandmarkerPromise;
}

/**
 * Runs MediaPipe FaceLandmarker locally on the player's own <video> element at ~3 FPS,
 * smooths blendshapes across 3 frames with a 1.5s debounce, and reports vibe transitions.
 */
export function usePokerFaceMeter({
  videoElement,
  enabled,
  isCameraActive,
  onVibeChange,
}: UsePokerFaceMeterOptions): UsePokerFaceMeterResult {
  const [vibe, setVibe] = useState<PokerFaceVibe | null>(null);
  const [confidence, setConfidence] = useState<number>(0);
  const [status, setStatus] = useState<PokerFaceMeterStatus>("idle");

  const onVibeChangeRef = useRef(onVibeChange);
  onVibeChangeRef.current = onVibeChange;

  const smootherRef = useRef<PokerFaceSmoother>(
    new PokerFaceSmoother({ windowSize: 3, debounceMs: 1500 })
  );
  const lastEmittedVibeRef = useRef<PokerFaceVibe | null>(null);
  const lastTimestampMsRef = useRef<number>(0);

  useEffect(() => {
    const clearPublishedVibe = () => {
      smootherRef.current.reset();
      if (lastEmittedVibeRef.current !== null) {
        lastEmittedVibeRef.current = null;
        setVibe(null);
        setConfidence(0);
        onVibeChangeRef.current?.(null, 0);
      }
    };

    if (!enabled || !isCameraActive || !videoElement) {
      clearPublishedVibe();
      setStatus("idle");
      return;
    }

    let cancelled = false;
    let intervalId: ReturnType<typeof setInterval> | null = null;
    let consecutiveErrors = 0;

    setStatus("loading");

    const handleVisibilityChange = () => {
      if (cancelled) return;
      if (document.hidden) {
        setStatus("paused");
      } else if (intervalId !== null) {
        setStatus("active");
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);

    void getSharedFaceLandmarker().then((landmarker) => {
      if (cancelled) return;

      if (!landmarker) {
        setStatus("unavailable");
        return;
      }

      setStatus(document.hidden ? "paused" : "active");

      const runFrame = () => {
        if (cancelled || document.hidden) return;
        if (
          !videoElement ||
          videoElement.paused ||
          videoElement.ended ||
          videoElement.readyState < 2 ||
          videoElement.videoWidth === 0 ||
          videoElement.videoHeight === 0
        ) {
          return;
        }

        try {
          // MediaPipe requires strictly increasing timestamps for VIDEO mode
          const perfNow = Math.round(performance.now());
          const timestampMs =
            perfNow > lastTimestampMsRef.current
              ? perfNow
              : lastTimestampMsRef.current + 1;
          lastTimestampMsRef.current = timestampMs;

          const result = landmarker.detectForVideo(videoElement, timestampMs);
          consecutiveErrors = 0;

          const categories = result?.faceBlendshapes?.[0]?.categories;
          if (!categories || categories.length === 0) {
            return;
          }

          const smoothed = smootherRef.current.push(categories, Date.now());
          if (smoothed.changed || lastEmittedVibeRef.current !== smoothed.vibe) {
            lastEmittedVibeRef.current = smoothed.vibe;
            setVibe(smoothed.vibe);
            setConfidence(smoothed.confidence);
            onVibeChangeRef.current?.(smoothed.vibe, smoothed.confidence);
          }
        } catch {
          consecutiveErrors += 1;
          // Stop cleanly without spamming console if WebGL context is lost or unsupported
          if (consecutiveErrors >= 5) {
            if (intervalId !== null) {
              clearInterval(intervalId);
              intervalId = null;
            }
            setStatus("unavailable");
          }
        }
      };

      // Kick off first sample shortly after stream settles, then poll at ~3 FPS
      runFrame();
      intervalId = setInterval(runFrame, DETECTION_INTERVAL_MS);
    });

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      if (intervalId !== null) {
        clearInterval(intervalId);
      }
      clearPublishedVibe();
    };
  }, [videoElement, enabled, isCameraActive]);

  return { vibe, confidence, status };
}
