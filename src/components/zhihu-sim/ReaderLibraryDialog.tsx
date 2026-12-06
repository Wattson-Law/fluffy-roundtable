"use client";
import { ArrowUpRight, LogOut, X } from "lucide-react";
import { useEffect, useState } from "react";
import { PaperDialog } from "@/components/companion/PaperDialog";
import { loadReaderAccount, logoutReader, readerLoginHref, type ReaderAccount, type ReaderLibraryItem } from "@/lib/reader-account";

const kinds: Record<string, string> = { answer: "回答", article: "文章", zvideo: "视频", pin: "想法", question: "问题" };

/** 「我的知乎收藏」：只在服务端临时拉取，不落库；只有被点中的那一篇会带进圆桌。 */
export function ReaderLibraryDialog({ account, onClose, onSignedOut, onBring }: {
  account: ReaderAccount;
  onClose: () => void;
  onSignedOut: () => void;
  onBring: (item: ReaderLibraryItem) => void;
}) {
  const [lib, setLib] = useState<ReaderAccount | null>(null);
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    if (!account.hasUserDataApi) return;
    const c = new AbortController();
    loadReaderAccount(true, c.signal).then((v) => {
      if (c.signal.aborted) return;
      setLib(v);
      if (v.expired || (v.enabled && !v.authenticated)) onSignedOut();
    });
    return () => c.abort();
  }, [account.hasUserDataApi, onSignedOut]);
  const loading = !!account.hasUserDataApi && !lib;
  const sections: [string, ReaderLibraryItem[]][] = [
    ["近期收藏", lib?.collections ?? []],
    ["我的创作", lib?.contents ?? []],
  ];
  const empty = !loading && sections.every(([, rows]) => !rows.length);
  return (
    <PaperDialog className="shelf-dialog" label="我的知乎收藏" onClose={onClose}>
      <div className="shelf-content reader-library">
        <header className="sheet-header">
          <div>
            <div className="kicker">MY ZHIHU SHELF</div>
            <h2>把我的知乎收藏搬上圆桌</h2>
          </div>
          <button className="icon-b" onClick={onClose} aria-label="关闭我的知乎收藏">
            <X size={18} />
          </button>
        </header>
        <div className="shelf-list">
          <p className="library-privacy">
            {account.user?.name ? <b>{account.user.name}</b> : null} 你好。收藏只在你打开这页时临时读取，服务端不落库；
            只有你点中的那一篇，会被带进圆桌给四位伙伴读。
          </p>
          {lib?.expired && (
            <p className="library-note" role="status">
              知乎授权已过期，为了不读错人，糯糯先停下了。<a href={readerLoginHref}>重新登录知乎</a>
            </p>
          )}
          {loading && <p className="library-note" role="status">糯糯正在帮你翻收藏夹…</p>}
          {!account.hasUserDataApi && (
            <p className="library-note">
              已通过知乎账号安全登录（AES-256-GCM 加密 HttpOnly Cookie，服务端零落库）。当前在线环境未配置开放平台 Access Secret，收藏夹暂不读取；你可以直接从首页热榜或任意文章点右下角看山带进圆桌共读。
            </p>
          )}
          {account.hasUserDataApi && empty && !lib?.expired && (
            <p className="library-note">最近还没有公开的收藏或创作。去知乎收藏一篇，再回来点开这里吧。</p>
          )}
          {sections.map(([title, rows]) => rows.length > 0 && (
            <section key={title} className="library-section" aria-label={title}>
              <h3>{title}</h3>
              <ul>
                {rows.map((item) => (
                  <li key={item.id}>
                    <div>
                      <small>{kinds[item.contentType] ?? "内容"}{item.author ? ` · ${item.author}` : ""}{item.likeCount ? ` · ${item.likeCount} 赞同` : ""}</small>
                      <b>{item.title}</b>
                      {item.summary && <p>{item.summary.slice(0, 90)}</p>}
                    </div>
                    <button onClick={() => onBring(item)} aria-label={`带去圆桌聊：${item.title}`}>
                      带去圆桌聊 <ArrowUpRight size={13} />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          <button
            className="library-logout"
            disabled={leaving}
            onClick={async () => {
              setLeaving(true);
              await logoutReader();
              onSignedOut();
              onClose();
            }}
          >
            <LogOut size={14} /> 退出知乎账号
          </button>
        </div>
      </div>
    </PaperDialog>
  );
}
