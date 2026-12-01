"use client";
import { useEffect, useSyncExternalStore } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { isSoundMuted, setSoundMuted, unlockPetAudio } from "@/lib/pet-sound";
const changed = "fluffy-sound-change";
function subscribe(fn: () => void) {
  window.addEventListener(changed, fn);
  window.addEventListener("storage", fn);
  return () => {
    window.removeEventListener(changed, fn);
    window.removeEventListener("storage", fn);
  };
}
export const useMuted = () => useSyncExternalStore(subscribe, isSoundMuted, () => false);
export function useFirstAudioGesture() {
  useEffect(() => {
    const off = () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
    const unlock = () => {
      if (!isSoundMuted()) void unlockPetAudio();
      off();
    };
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    return off;
  }, []);
}
export function SoundToggle() {
  const muted = useMuted();
  return (
    <button
      type="button"
      className="sound-switch"
      aria-label={muted ? "开启声音" : "静音"}
      title={muted ? "开启声音" : "静音"}
      onClick={() => {
        setSoundMuted(!muted);
        if (muted) void unlockPetAudio();
        window.dispatchEvent(new Event(changed));
      }}
    >
      {muted ? <VolumeX size={19} /> : <Volume2 size={19} />}
    </button>
  );
}
