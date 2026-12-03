export function normalizeAppAssetUrl(url: string): string {
  if (!url) return url;
  if (url === '/assets/zeeque-letterhead.png') {
    return './assets/zeeque-letterhead.png';
  }
  return url;
}
