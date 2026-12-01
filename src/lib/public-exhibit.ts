/** Only the separate Pages browser build defines this flag. No provider URL or key is public. */
declare const __FLUFFY_PUBLIC_EXHIBIT__: boolean;
export const publicExhibit = typeof __FLUFFY_PUBLIC_EXHIBIT__ !== "undefined" && __FLUFFY_PUBLIC_EXHIBIT__;

// Only these non-secret, build-time switches are inlined by Next. The portable file build has no Node global.
function editionFlags() {
  try { return { hosted: process.env.NEXT_PUBLIC_REVIEW_EDITION === "1", live: process.env.NEXT_PUBLIC_REVIEW_FEED === "live" }; }
  catch { return { hosted: false, live: false }; }
}
const flags = editionFlags();
export const reviewEdition = !publicExhibit && flags.hosted;
export const editorialCatalog = publicExhibit || (reviewEdition && !flags.live);

/** Keep the canonical sample ID in storage, resolve only its link relative to the real app entry. */
export function readingHref(url: string | undefined): string | undefined {
  return publicExhibit && url?.startsWith("/?sample=") ? url.slice(1) : url;
}
