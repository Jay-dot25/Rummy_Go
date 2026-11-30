import type { PokerFaceVibe } from "../types";

export type { PokerFaceVibe };

export interface BlendshapeCategory {
  categoryName: string;
  score: number;
}

export interface PokerFaceMeta {
  vibe: PokerFaceVibe;
  emoji: string;
  label: string;
  displayText: string;
  /** Tailwind styling classes for the VideoTile glassmorphic pill */
  pillClass: string;
  /** Hex/RGBA colors for HTML5 Canvas Polaroid stamping */
  canvasBg: string;
  canvasBorder: string;
  canvasText: string;
}

export const VALID_POKER_FACE_VIBES: readonly PokerFaceVibe[] = [
  "STONE_COLD",
  "SMIRK",
  "SWEATING",
  "SHOCKED",
] as const;

export const POKER_FACE_META: Record<PokerFaceVibe, PokerFaceMeta> = {
  STONE_COLD: {
    vibe: "STONE_COLD",
    emoji: "🗿",
    label: "Stone Cold",
    displayText: "🗿 Stone Cold",
    pillClass:
      "bg-slate-950/75 border-slate-300/35 text-slate-100 shadow-[0_2px_10px_rgba(0,0,0,0.45)]",
    canvasBg: "rgba(15, 23, 42, 0.88)",
    canvasBorder: "rgba(203, 213, 225, 0.55)",
    canvasText: "#f1f5f9",
  },
  SMIRK: {
    vibe: "SMIRK",
    emoji: "😏",
    label: "Sus Smirk",
    displayText: "😏 Sus Smirk",
    pillClass:
      "bg-amber-950/80 border-amber-300/55 text-amber-100 shadow-[0_2px_12px_rgba(245,158,11,0.3)]",
    canvasBg: "rgba(69, 26, 3, 0.90)",
    canvasBorder: "rgba(252, 211, 77, 0.72)",
    canvasText: "#fef3c7",
  },
  SWEATING: {
    vibe: "SWEATING",
    emoji: "😅",
    label: "Sweating",
    displayText: "😅 Sweating",
    pillClass:
      "bg-sky-950/80 border-sky-300/55 text-sky-100 shadow-[0_2px_12px_rgba(56,189,248,0.3)]",
    canvasBg: "rgba(8, 47, 73, 0.90)",
    canvasBorder: "rgba(125, 211, 252, 0.72)",
    canvasText: "#e0f2fe",
  },
  SHOCKED: {
    vibe: "SHOCKED",
    emoji: "😱",
    label: "Shocked",
    displayText: "😱 Shocked",
    pillClass:
      "bg-rose-950/85 border-rose-300/60 text-rose-100 shadow-[0_2px_12px_rgba(244,63,94,0.38)]",
    canvasBg: "rgba(76, 5, 25, 0.92)",
    canvasBorder: "rgba(253, 164, 175, 0.78)",
    canvasText: "#ffe4e6",
  },
};

export interface PokerFaceClassification {
  vibe: PokerFaceVibe;
  confidence: number;
  scores: Record<PokerFaceVibe, number>;
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

export function isPokerFaceVibe(value: unknown): value is PokerFaceVibe {
  return (
    typeof value === "string" &&
    (value === "STONE_COLD" ||
      value === "SMIRK" ||
      value === "SWEATING" ||
      value === "SHOCKED")
  );
}

/**
 * Extracts a lookup map of blendshape categoryName -> clamped score [0, 1].
 */
export function buildBlendshapeMap(
  categories: readonly BlendshapeCategory[] | null | undefined
): Record<string, number> {
  const map: Record<string, number> = {};
  if (!categories) return map;
  for (const item of categories) {
    if (item && typeof item.categoryName === "string") {
      map[item.categoryName] = clamp01(item.score);
    }
  }
  return map;
}

/**
 * Maps MediaPipe FaceLandmarker blendshapes into one of the 4 RummyGo table vibes:
 * - SHOCKED: High jawOpen + eyeWideLeft / eyeWideRight
 * - SMIRK: Elevated mouthSmileLeft / mouthSmileRight (extra boost for asymmetric smirk)
 * - SWEATING: Elevated browInnerUp + browDownLeft/Right or mouthPressLeft/Right
 * - STONE_COLD: Neutral / steady baseline
 */
export function classifyBlendshapes(
  categories: readonly BlendshapeCategory[] | null | undefined
): PokerFaceClassification {
  const bs = buildBlendshapeMap(categories);
  const get = (name: string): number => bs[name] ?? 0;

  // 1. SHOCKED: jawOpen + eyeWideLeft / eyeWideRight
  const jawOpen = get("jawOpen");
  const eyeWideLeft = get("eyeWideLeft");
  const eyeWideRight = get("eyeWideRight");
  const eyeWideAvg = (eyeWideLeft + eyeWideRight) / 2;
  const eyeWideMax = Math.max(eyeWideLeft, eyeWideRight);
  const browOuterLift = (get("browOuterUpLeft") + get("browOuterUpRight")) / 2;

  const hasShockPair = jawOpen >= 0.3 && eyeWideMax >= 0.25;
  const shockedScore = clamp01(
    hasShockPair
      ? jawOpen * 0.5 + eyeWideAvg * 0.4 + browOuterLift * 0.1 + 0.14
      : jawOpen * 0.35 + eyeWideAvg * 0.35
  );

  // 2. SMIRK: mouthSmileLeft / mouthSmileRight (boosted for asymmetric smirk)
  const smileLeft = get("mouthSmileLeft");
  const smileRight = get("mouthSmileRight");
  const smileMax = Math.max(smileLeft, smileRight);
  const smileAvg = (smileLeft + smileRight) / 2;
  const smileAsymmetry = Math.abs(smileLeft - smileRight);
  const dimpleMax = Math.max(get("mouthDimpleLeft"), get("mouthDimpleRight"));

  const isAsymmetricSmirk = smileAsymmetry >= 0.14 && smileMax >= 0.24;
  const isClearSmile = smileMax >= 0.36;
  const smirkScore = clamp01(
    isAsymmetricSmirk
      ? smileMax * 0.55 + smileAsymmetry * 0.55 + dimpleMax * 0.12
      : isClearSmile
      ? smileAvg * 0.65 + smileMax * 0.25 + dimpleMax * 0.1
      : smileAvg * 0.45 + smileAsymmetry * 0.25
  );

  // 3. SWEATING: browInnerUp + browDownLeft/Right or mouthPressLeft/Right
  const browInnerUp = get("browInnerUp");
  const browDownAvg = (get("browDownLeft") + get("browDownRight")) / 2;
  const browDownMax = Math.max(get("browDownLeft"), get("browDownRight"));
  const mouthPressAvg = (get("mouthPressLeft") + get("mouthPressRight")) / 2;
  const mouthPressMax = Math.max(get("mouthPressLeft"), get("mouthPressRight"));
  const mouthFrownAvg = (get("mouthFrownLeft") + get("mouthFrownRight")) / 2;
  const tensionSecondary = Math.max(browDownMax, mouthPressMax, mouthFrownAvg);

  const hasSweatCombo =
    (browInnerUp >= 0.25 && tensionSecondary >= 0.2) ||
    (browDownAvg >= 0.34 && mouthPressAvg >= 0.3);
  const sweatingScore = clamp01(
    hasSweatCombo
      ? browInnerUp * 0.44 +
          Math.max(browDownAvg, mouthPressAvg) * 0.42 +
          tensionSecondary * 0.14 +
          0.1
      : browInnerUp * 0.32 + browDownAvg * 0.26 + mouthPressAvg * 0.24
  );

  const maxExpressive = Math.max(shockedScore, smirkScore, sweatingScore);
  const stoneColdScore = clamp01(1 - maxExpressive * 0.9);

  const scores: Record<PokerFaceVibe, number> = {
    STONE_COLD: Number(stoneColdScore.toFixed(3)),
    SMIRK: Number(smirkScore.toFixed(3)),
    SWEATING: Number(sweatingScore.toFixed(3)),
    SHOCKED: Number(shockedScore.toFixed(3)),
  };

  // Threshold checks with priority for distinct expressive signals
  const SHOCKED_THRESHOLD = 0.42;
  const SMIRK_THRESHOLD = 0.34;
  const SWEATING_THRESHOLD = 0.36;

  const candidates: Array<{ vibe: PokerFaceVibe; score: number }> = [];
  if (hasShockPair && shockedScore >= SHOCKED_THRESHOLD) {
    candidates.push({ vibe: "SHOCKED", score: shockedScore });
  }
  if ((isAsymmetricSmirk || isClearSmile) && smirkScore >= SMIRK_THRESHOLD) {
    candidates.push({ vibe: "SMIRK", score: smirkScore });
  }
  if (hasSweatCombo && sweatingScore >= SWEATING_THRESHOLD) {
    candidates.push({ vibe: "SWEATING", score: sweatingScore });
  }

  if (candidates.length > 0) {
    // Pick highest scoring expressive vibe (tie-break: SHOCKED > SWEATING > SMIRK)
    candidates.sort((a, b) => b.score - a.score);
    const winner = candidates[0];
    return {
      vibe: winner.vibe,
      confidence: Number(clamp01(winner.score).toFixed(2)),
      scores,
    };
  }

  return {
    vibe: "STONE_COLD",
    confidence: Number(Math.max(0.55, stoneColdScore).toFixed(2)),
    scores,
  };
}

export interface PokerFaceSmootherOptions {
  /** Number of frames to average in rolling window (default: 3) */
  windowSize?: number;
  /** Minimum sustained duration (ms) before emitting a vibe change (default: 1500) */
  debounceMs?: number;
}

export interface SmoothedPokerFaceResult {
  /** Current emitted vibe (null only if no frames pushed yet) */
  vibe: PokerFaceVibe;
  confidence: number;
  /** True only when the emitted vibe changed (or initialized on first reading) */
  changed: boolean;
  /** Un-debounced instantaneous candidate from the rolling window */
  candidateVibe: PokerFaceVibe;
}

/**
 * Smooths raw MediaPipe blendshape readings across a rolling 3-frame window
 * and enforces a 1.5s debounce before emitting any vibe transition.
 */
export class PokerFaceSmoother {
  private readonly windowSize: number;
  private readonly debounceMs: number;
  private frameBuffer: Array<Record<string, number>> = [];
  private emittedVibe: PokerFaceVibe | null = null;
  private emittedConfidence = 0.85;
  private pendingVibe: PokerFaceVibe | null = null;
  private pendingSinceMs = 0;

  constructor(options: PokerFaceSmootherOptions = {}) {
    this.windowSize = Math.max(1, Math.floor(options.windowSize ?? 3));
    this.debounceMs = Math.max(0, options.debounceMs ?? 1500);
  }

  public reset(): void {
    this.frameBuffer = [];
    this.emittedVibe = null;
    this.emittedConfidence = 0.85;
    this.pendingVibe = null;
    this.pendingSinceMs = 0;
  }

  public getCurrentVibe(): PokerFaceVibe | null {
    return this.emittedVibe;
  }

  public push(
    categories: readonly BlendshapeCategory[] | null | undefined,
    nowMs: number = Date.now()
  ): SmoothedPokerFaceResult {
    const map = buildBlendshapeMap(categories);
    this.frameBuffer.push(map);
    if (this.frameBuffer.length > this.windowSize) {
      this.frameBuffer.shift();
    }

    // Compute rolling average across buffered frames
    const keySet = new Set<string>();
    for (const frame of this.frameBuffer) {
      for (const key of Object.keys(frame)) {
        keySet.add(key);
      }
    }

    const averaged: BlendshapeCategory[] = [];
    const count = this.frameBuffer.length;
    for (const categoryName of Array.from(keySet)) {
      let sum = 0;
      for (const frame of this.frameBuffer) {
        sum += frame[categoryName] ?? 0;
      }
      averaged.push({ categoryName, score: sum / count });
    }

    const classification = classifyBlendshapes(averaged);
    const candidateVibe = classification.vibe;

    // First reading initializes baseline immediately
    if (this.emittedVibe === null) {
      this.emittedVibe = candidateVibe;
      this.emittedConfidence = classification.confidence;
      this.pendingVibe = null;
      this.pendingSinceMs = 0;
      return {
        vibe: this.emittedVibe,
        confidence: this.emittedConfidence,
        changed: true,
        candidateVibe,
      };
    }

    // Same as current emitted vibe -> cancel any pending transition
    if (candidateVibe === this.emittedVibe) {
      this.pendingVibe = null;
      this.pendingSinceMs = 0;
      this.emittedConfidence = classification.confidence;
      return {
        vibe: this.emittedVibe,
        confidence: this.emittedConfidence,
        changed: false,
        candidateVibe,
      };
    }

    // Different vibe detected -> start or continue debounce timer
    if (this.pendingVibe !== candidateVibe) {
      this.pendingVibe = candidateVibe;
      this.pendingSinceMs = nowMs;
      return {
        vibe: this.emittedVibe,
        confidence: this.emittedConfidence,
        changed: false,
        candidateVibe,
      };
    }

    if (nowMs - this.pendingSinceMs >= this.debounceMs) {
      this.emittedVibe = candidateVibe;
      this.emittedConfidence = classification.confidence;
      this.pendingVibe = null;
      this.pendingSinceMs = 0;
      return {
        vibe: this.emittedVibe,
        confidence: this.emittedConfidence,
        changed: true,
        candidateVibe,
      };
    }

    return {
      vibe: this.emittedVibe,
      confidence: this.emittedConfidence,
      changed: false,
      candidateVibe,
    };
  }
}
