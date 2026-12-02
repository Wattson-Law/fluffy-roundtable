"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { answersFor, knownTopics, readingItems, searchReading } from "@/lib/hot-feed-data";
import { editorialCatalog } from "@/lib/public-exhibit";
import { findCompanionPickTopic, type CompanionPickTopic } from "@/lib/companion-picks";
import type { ZhihuItem } from "@/types";

type View = { kind: "home" } | { kind: "sample"; item: ZhihuItem } | { kind: "topic"; title: string } | { kind: "pick"; topic: CompanionPickTopic } | { kind: "search"; term: string };
type Sheet = { question: string | null; answers: ZhihuItem[]; answersLoading: boolean; };
const homeSheet: Sheet = { question: null, answers: [], answersLoading: false };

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
      setSheet({ ...homeSheet, question: view.item.title, answers: [view.item] }); return;
    }
    if (view.kind === "pick") {
      setSheet({ ...homeSheet, question: view.topic.title, answers: view.topic.answers }); return;
    }
    if (view.kind === "topic") {
      setSheet({ ...homeSheet, question: view.title, answers: answersFor(view.title) }); return;
    }
    const question = view.term;
    const local = searchReading(question);
    if (editorialCatalog) {
      setSheet({ ...homeSheet, question, answers: local });
      return;
    }
    const c = new AbortController(); active.current = c;
    setSheet({ ...homeSheet, question, answersLoading: true });
    try {
      const r = await fetch(`/api/zhihu/search?q=${encodeURIComponent(question)}&count=10`, { signal: c.signal });
      const data = await r.json();
      if (!c.signal.aborted) setSheet({ ...homeSheet, question, answers: [...(r.ok && Array.isArray(data.items) ? data.items : []), ...local] });
    } catch {
      if (!c.signal.aborted) setSheet({ ...homeSheet, question, answers: local });
    }
  }, []);
  useEffect(() => {
    const restore = () => {
      const params = new URLSearchParams(location.search);
      const id = params.get("sample");
      const topic = knownTopics.find(q => q.id === params.get("topic"));
      const item = readingItems.find(s => s.id === id);
      const pick = findCompanionPickTopic(params.get("pick") ?? "");
      const term = queries.current.get(history.state?.frQuery);
      void show(item ? { kind: "sample", item } : topic ? { kind: "topic", title: topic.title } : pick ? { kind: "pick", topic: pick } : term ? { kind: "search", term } : { kind: "home" });
    };
    restore(); window.addEventListener("popstate", restore);
    return () => { active.current?.abort(); window.removeEventListener("popstate", restore); };
  }, [show]);
  function navigate(view: View) {
    const next = new URL(location.href);
    next.searchParams.delete("sample"); next.searchParams.delete("topic"); next.searchParams.delete("pick"); next.hash = "";
    const state = { ...history.state }; delete state.frQuery;
    if (view.kind === "sample") next.searchParams.set("sample", view.item.id);
    if (view.kind === "topic") next.searchParams.set("topic", knownTopics.find(q => q.title === view.title)!.id);
    if (view.kind === "pick") next.searchParams.set("pick", view.topic.id);
    if (view.kind === "search") {
      const key = crypto.randomUUID(); queries.current.set(key, view.term);
      if (queries.current.size > 24) queries.current.delete(queries.current.keys().next().value!);
      state.frQuery = key;
    }
    if (next.href !== location.href || state.frQuery !== history.state?.frQuery) history.pushState(state, "", next);
    void show(view); window.scrollTo({ top: 0 });
  }
  return { ...sheet, home: () => navigate({ kind: "home" }), openSample: (item: ZhihuItem) => navigate({ kind: "sample", item }),
    openPick: (id: string) => {
      const topic = findCompanionPickTopic(id);
      if (!topic) return false;
      navigate({kind: "pick", topic});
      return true;
    },
    openHot: (q: {id: string; title: string; url: string}) => navigate(knownTopics.some(t => t.url === q.url) ? {kind: "topic", title: q.title} : {kind: "search", term: q.title}),
    openQuestion: (q: string) => { if (q.trim()) navigate({ kind: "search", term: q.trim() }); } };
}
