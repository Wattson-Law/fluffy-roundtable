"use client";
import { useEffect, useRef, useState } from "react";
import { Cat } from "lucide-react";
import { names } from "@/lib/companion";
import { stickerArt } from "@/lib/art";
import { stickersForSpeaker, type Sticker } from "@/lib/sticker-pack";
import { playPetSound } from "@/lib/pet-sound";
import type { Speaker } from "@/types";
export function StickerPicker({ onPick }: { onPick: (s: Sticker) => void }) {
  const [open, setOpen] = useState(false),
    [pet, setPet] = useState<Speaker>("purr_cat");
  const control = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    function outside(event: PointerEvent) {
      if (!control.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", outside, true);
    return () => document.removeEventListener("pointerdown", outside, true);
  }, [open]);
  return (
    <div
      ref={control}
      className="sticker-control"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(e) => {
        if (open && e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          setOpen(false);
          e.currentTarget.querySelector("button")?.focus();
        }
      }}
    >
      <button
        type="button"
        className="picker-trigger"
        aria-label="选择贴纸"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <Cat size={18} />
      </button>
      {open && (
        <section className="sticker-sheet" aria-label="伙伴贴纸">
          <b>伙伴贴纸</b>
          <div className="sticker-tabs">
            {(Object.keys(names) as Speaker[]).map((p) => (
              <button type="button" key={p} aria-pressed={p === pet} onClick={() => setPet(p)}>
                {names[p]}
              </button>
            ))}
          </div>
          <div className="sticker-grid">
            {stickersForSpeaker(pet).map((s) => (
              <button
                type="button"
                key={s.id}
                aria-label={s.label}
                title={s.label}
                onClick={() => {
                  playPetSound("sticker_plop");
                  onPick(s);
                  setOpen(false);
                }}
              >
                <img src={stickerArt(s.id)} alt="" />
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
