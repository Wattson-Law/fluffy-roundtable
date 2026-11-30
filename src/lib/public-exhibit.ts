/** Only the separate Pages browser build defines this flag. No provider URL or key is public. */
declare const __FLUFFY_PUBLIC_EXHIBIT__: boolean;
export const publicExhibit = typeof __FLUFFY_PUBLIC_EXHIBIT__ !== "undefined" && __FLUFFY_PUBLIC_EXHIBIT__;

/** Keep the canonical sample ID in storage, resolve only its link relative to the real app entry. */
export function readingHref(url: string | undefined): string | undefined {
  return publicExhibit && url?.startsWith("/?sample=") ? url.slice(1) : url;
}
