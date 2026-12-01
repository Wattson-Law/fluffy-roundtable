"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { sampleItems } from "@/lib/reading-samples";
import { editorialCatalog } from "@/lib/public-exhibit";
import type { ZhihuItem } from "@/types";

type View = { kind: "home" } | { kind: "sample"; item: ZhihuItem } | { kind: "search"; term: string };
type Sheet = { question: string | null; answers: ZhihuItem[]; sample: boolean; answersLoading: boolean; reason?: string };
const homeSheet: Sheet = { question: null, answers: [], sample: false, answersLoading: false };

/** Back and forward stay inside this reading session. Public editorial IDs are shareable;
 * a typed query lives only in this document, never in the address bar or persisted history state. */
export function useArticleView() {
  const [sheet, setSheet] = useState<Sheet>(homeSheet);
  const active = useRef<AbortController | null>(null);
  const queries = useRef(new Map<string, string>());
  const show = useCallback(async (view: View) => {
    active.current?.abort(); active.current = null;
    if (view.kind === "home") { setSheet(homeSheet); return; }
    if (view.kind === "sample") {
      setSheet({ ...homeSheet, question: view.item.title, sample: true, answers: [view.item] }); return;
    }
    const question = view.term;
    if (editorialCatalog) {
      setSheet({ ...homeSheet, question, sample: true, answers: sampleItems.filter(item => (item.title + item.contentText).includes(question)) });
      return;
    }
    const c = new AbortController(); active.current = c;
    setSheet({ ...homeSheet, question, answersLoading: true });
    try {
      const r = await fetch(`/api/zhihu/search?q=${encodeURIComponent(question)}&count=10`, { signal: c.signal });
      const data = await r.json();
      if (!c.signal.aborted) setSheet({ ...homeSheet, question, answers: data.items ?? [], reason: !r.ok || data.degraded ? "检索暂时没有返回内容" : undefined });
    } catch {
      if (!c.signal.aborted) setSheet({ ...homeSheet, question, reason: "连接暂时中断" });
    }
  }, []);
  useEffect(() => {
    const restore = () => {
      const id = new URLSearchParams(location.search).get("sample");
      const item = sampleItems.find(s => s.id === id);
      const term = queries.current.get(history.state?.frQuery);
      void show(item ? { kind: "sample", item } : term ? { kind: "search", term } : { kind: "home" });
    };
    restore(); window.addEventListener("popstate", restore);
    return () => { active.current?.abort(); window.removeEventListener("popstate", restore); };
  }, [show]);
  function navigate(view: View) {
    const next = new URL(location.href);
    next.searchParams.delete("sample"); next.hash = "";
    const state = { ...history.state }; delete state.frQuery;
    if (view.kind === "sample") next.searchParams.set("sample", view.item.id);
    if (view.kind === "search") {
      const key = crypto.randomUUID(); queries.current.set(key, view.term);
      if (queries.current.size > 24) queries.current.delete(queries.current.keys().next().value!);
      state.frQuery = key;
    }
    if (next.href !== location.href || state.frQuery !== history.state?.frQuery) history.pushState(state, "", next);
    void show(view); window.scrollTo({ top: 0 });
  }
  return { ...sheet, home: () => navigate({ kind: "home" }), openSample: (item: ZhihuItem) => navigate({ kind: "sample", item }),
    openQuestion: (q: string) => { if (q.trim()) navigate({ kind: "search", term: q.trim() }); } };
}
