/**
 * Optional reader sign-in, browser side. It never sees a token: the server keeps it in an HttpOnly cookie.
 * The public Pages exhibit has no server and a `connect-src 'none'` policy, so it never sends a request here.
 */
import { publicExhibit } from "./public-exhibit";
import { anySignal, timeoutSignal } from "./abort-any";

export interface ReaderAccountUser { name: string; avatar?: string; headline?: string }
export interface ReaderLibraryItem {
  id: string; title: string; summary: string; url: string; contentType: string; likeCount: number; author?: string;
}
export interface ReaderAccount {
  enabled: boolean;
  authenticated: boolean;
  user?: ReaderAccountUser;
  hasUserDataApi?: boolean;
  expired?: boolean;
  collections?: ReaderLibraryItem[];
  contents?: ReaderLibraryItem[];
}
export const signedOut: ReaderAccount = { enabled: false, authenticated: false };
export const readerLoginHref = "/api/auth/zhihu/login";

export async function loadReaderAccount(library = false, signal?: AbortSignal): Promise<ReaderAccount> {
  if (publicExhibit) return signedOut;
  try {
    const timeout = timeoutSignal(library ? 12000 : 6000);
    const res = await fetch(`/api/auth/zhihu/me${library ? "?include=library" : ""}`, {
      cache: "no-store", credentials: "same-origin", signal: signal ? anySignal([signal, timeout]) : timeout,
    });
    if (!res.ok) return signedOut;
    const v = (await res.json()) as ReaderAccount;
    return v && typeof v.enabled === "boolean" ? v : signedOut;
  } catch {
    return signedOut;
  }
}

export async function logoutReader(): Promise<boolean> {
  if (publicExhibit) return true;
  try {
    const res = await fetch("/api/auth/zhihu/logout", { method: "POST", credentials: "same-origin", signal: timeoutSignal(6000) });
    return res.ok;
  } catch {
    return false;
  }
}

/** Only the one article the reader clicks becomes table material. */
export function libraryToReading(item: ReaderLibraryItem) {
  const text = item.summary || item.title;
  return {
    id: item.id,
    title: item.title,
    contentText: text,
    url: item.url,
    author: item.author || "知乎答主",
    authoritylevel: 0,
    voteUpCount: item.likeCount,
    commentCount: 0,
    comments: [] as string[],
    contentType: item.contentType,
  };
}
