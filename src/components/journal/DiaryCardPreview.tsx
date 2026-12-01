"use client";
import { useEffect, useRef, useState } from "react";
import { Download, Copy, Image as ImageIcon } from "lucide-react";
import { renderDiaryCardCanvas, type DiaryCardData } from "@/lib/diary-card";
import { stickerArt } from "@/lib/art";
import { playPetSound } from "@/lib/pet-sound";

export function DiaryCardPreview({ day, summary }: DiaryCardData) {
  const host = useRef<HTMLDivElement>(null),
    [portrait, setPortrait] = useState<HTMLImageElement>();
  const [status, setStatus] = useState("");
  useEffect(() => {
    const img = new Image();
    img.onload = () => setPortrait(img);
    img.src = stickerArt("nuonuo_wave");
    return () => {
      img.onload = null;
    };
  }, []);
  useEffect(() => {
    if (!host.current) return;
    try {
      const canvas = renderDiaryCardCanvas({ day, summary, portrait });
      canvas.setAttribute("role", "img");
      canvas.setAttribute("aria-label", `${day.date} · ${day.quote ?? "阅读日记"}`);
      host.current.replaceChildren(canvas);
    } catch {
      host.current.replaceChildren();
      setStatus("这台设备暂时不能生成图片，摘录仍在手账里。");
    }
  }, [day, summary, portrait]);
  function download() {
    const canvas = host.current?.querySelector("canvas");
    if (!canvas) return;
    canvas.toBlob((blob) => {
      if (!blob) {
        setStatus("这次没有生成图片，请重试。");
        return;
      }
      const url = URL.createObjectURL(blob),
        a = document.createElement("a");
      a.href = url;
      a.download = `糯糯手账-${day.date}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      playPetSound("stamp");
      setStatus("日记卡已生成。");
    }, "image/png");
  }
  return (
    <aside className="diary-preview">
      <h3>
        <ImageIcon size={18} />
        4:5 分享卡片实时预览
      </h3>
      <div ref={host} className="card-canvas" />
      <div className="export-actions">
        <button onClick={download}>
          <Download size={15} />
          下载 4:5 高清 PNG 日记卡
        </button>
        <button
          disabled={!day.quote}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(day.quote!);
              setStatus("金句已复制。");
            } catch {
              setStatus("复制未获允许，可以直接选中左侧摘录复制。");
            }
          }}
        >
          <Copy size={15} />
          复制今日金句
        </button>
      </div>
      <small role="status">{status}</small>
    </aside>
  );
}
