export function createIntentPrefetcher(
  prefetch: (href: string) => void
): (href: string) => void {
  const prefetchedHrefs = new Set<string>();

  return (href) => {
    if (prefetchedHrefs.has(href)) return;
    prefetchedHrefs.add(href);
    prefetch(href);
  };
}
