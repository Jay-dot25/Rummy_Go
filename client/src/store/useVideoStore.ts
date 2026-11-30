import { create } from "zustand";

export type VideoStatus = "connecting" | "live" | "audio-only" | "offline";

const POKER_FACE_STORAGE_KEY = "rummy_poker_face_enabled";

function readInitialPokerFaceEnabled(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const saved = window.localStorage.getItem(POKER_FACE_STORAGE_KEY);
    if (saved === "false") return false;
    return true;
  } catch {
    return true;
  }
}

interface VideoStoreState {
  token: string | null;
  serverUrl: string | null;
  isMicMuted: boolean;
  isCameraOff: boolean;
  isVideoCollapsed: boolean;
  isCompactVideo: boolean;
  pokerFaceEnabled: boolean;
  cameraPermissionDenied: boolean;
  micPermissionDenied: boolean;
  connectionError: string | null;
  activeSpeakers: string[];
  mutedRemotePlayerIds: string[];
  spotlightPlayerId: string | null;
  videoStatus: VideoStatus;
  videoStatusLabel: string;
  retryNonce: number;

  setVideoCredentials: (token: string, serverUrl: string) => void;
  setMicMuted: (muted: boolean) => void;
  setCameraOff: (off: boolean) => void;
  toggleMic: () => void;
  toggleCamera: () => void;
  toggleCollapsed: () => void;
  toggleCompactVideo: () => void;
  togglePokerFaceEnabled: () => void;
  setPokerFaceEnabled: (enabled: boolean) => void;
  toggleMuteRemotePlayer: (playerId: string) => void;
  setSpotlightPlayerId: (playerId: string | null) => void;
  setCameraPermissionDenied: (denied: boolean) => void;
  setMicPermissionDenied: (denied: boolean) => void;
  setConnectionError: (error: string | null) => void;
  setActiveSpeakers: (speakers: string[]) => void;
  setVideoStatus: (status: VideoStatus, label: string) => void;
  requestRetry: () => void;
  resetVideo: () => void;
}

export const useVideoStore = create<VideoStoreState>((set) => ({
  token: null,
  serverUrl: null,
  isMicMuted: false,
  isCameraOff: false,
  isVideoCollapsed: false,
  isCompactVideo: false,
  pokerFaceEnabled: readInitialPokerFaceEnabled(),
  cameraPermissionDenied: false,
  micPermissionDenied: false,
  connectionError: null,
  activeSpeakers: [],
  mutedRemotePlayerIds: [],
  spotlightPlayerId: null,
  videoStatus: "connecting",
  videoStatusLabel: "Connecting...",
  retryNonce: 0,

  setVideoCredentials: (token, serverUrl) =>
    set({ token, serverUrl, connectionError: null }),
  setMicMuted: (muted) => set({ isMicMuted: muted }),
  setCameraOff: (off) => set({ isCameraOff: off }),
  toggleMic: () => set((state) => ({ isMicMuted: !state.isMicMuted })),
  toggleCamera: () => set((state) => ({ isCameraOff: !state.isCameraOff })),
  toggleCollapsed: () => set((state) => ({ isVideoCollapsed: !state.isVideoCollapsed })),
  toggleCompactVideo: () => set((state) => ({ isCompactVideo: !state.isCompactVideo })),
  togglePokerFaceEnabled: () =>
    set((state) => {
      const next = !state.pokerFaceEnabled;
      if (typeof window !== "undefined") {
        try {
          window.localStorage.setItem(POKER_FACE_STORAGE_KEY, String(next));
        } catch {}
      }
      return { pokerFaceEnabled: next };
    }),
  setPokerFaceEnabled: (enabled) => {
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(POKER_FACE_STORAGE_KEY, String(enabled));
      } catch {}
    }
    set({ pokerFaceEnabled: enabled });
  },
  toggleMuteRemotePlayer: (playerId) =>
    set((state) => ({
      mutedRemotePlayerIds: state.mutedRemotePlayerIds.includes(playerId)
        ? state.mutedRemotePlayerIds.filter((id) => id !== playerId)
        : [...state.mutedRemotePlayerIds, playerId],
    })),
  setSpotlightPlayerId: (spotlightPlayerId) => set({ spotlightPlayerId }),
  setCameraPermissionDenied: (denied) =>
    set((state) => ({
      cameraPermissionDenied: denied,
      isCameraOff: denied ? true : state.isCameraOff,
    })),
  setMicPermissionDenied: (denied) =>
    set((state) => ({
      micPermissionDenied: denied,
      isMicMuted: denied ? true : state.isMicMuted,
    })),
  setConnectionError: (error) => set({ connectionError: error }),
  setActiveSpeakers: (speakers) =>
    set((state) => {
      if (
        state.activeSpeakers.length === speakers.length &&
        state.activeSpeakers.every((id, idx) => id === speakers[idx])
      ) {
        return state;
      }
      return { activeSpeakers: speakers };
    }),
  setVideoStatus: (status, label) =>
    set((state) =>
      state.videoStatus === status && state.videoStatusLabel === label
        ? state
        : { videoStatus: status, videoStatusLabel: label }
    ),
  requestRetry: () =>
    set((state) => ({
      retryNonce: state.retryNonce + 1,
      connectionError: null,
      videoStatus: "connecting",
      videoStatusLabel: "Connecting...",
    })),
  resetVideo: () =>
    set({
      token: null,
      serverUrl: null,
      isMicMuted: false,
      isCameraOff: false,
      cameraPermissionDenied: false,
      micPermissionDenied: false,
      connectionError: null,
      activeSpeakers: [],
      mutedRemotePlayerIds: [],
      spotlightPlayerId: null,
      videoStatus: "connecting",
      videoStatusLabel: "Connecting...",
    }),
}));
