import { X } from "lucide-react";
import type { ReactNode } from "react";

export function DockGuide({title, action, children, onOpen, onClose}: {
  title: string; action: string; children: ReactNode; onOpen: () => void; onClose: () => void;
}) {
  return <div className="window-toast dock-guide">
    <strong>{title}</strong>
    <button className="toast-close" aria-label={`收起${title}指引`} onClick={onClose}><X size={13} /></button>
    <p>{children}</p>
    <button className="toast-enter" onClick={onOpen}>{action}</button>
  </div>;
}
