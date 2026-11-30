/** Only the separate Pages browser build defines this flag. No provider URL or key is public. */
export const publicExhibit = process.env.NEXT_PUBLIC_ROADSHOW === "1";

/** Keep the canonical sample ID in storage, resolve only its link relative to the real app entry. */
export function readingHref(url: string | undefined): string | undefined {
  return publicExhibit && url?.startsWith("/?sample=") ? url.slice(1) : url;
}
