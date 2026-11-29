export function getIOSWebKitBrowser(userAgent: string): string | undefined {
  if (!/\bAppleWebKit\//.test(userAgent)) return;
  if (/\bEdgiOS\//.test(userAgent)) return 'Edge';
  if (/\bCriOS\//.test(userAgent)) return 'Chrome';
  if (/\bFxiOS\//.test(userAgent)) return 'Firefox';
}

// What rendering needs and older WebKit lacks. Safari and iOS 26 have all of it.
export function hasRenderingFeatures(): boolean {
  return (
    typeof VideoEncoder !== 'undefined' &&
    typeof VideoDecoder !== 'undefined' &&
    typeof FileSystemFileHandle !== 'undefined' &&
    'createWritable' in FileSystemFileHandle.prototype &&
    !!navigator.locks &&
    'popover' in HTMLElement.prototype
  );
}

// iOS browser brands use WebKit, so CriOS and FxiOS do not count as Chromium or
// Gecko. WebKit is judged by its features, because version numbers in its user
// agents differ between apps. Unknown engines receive the warning.
export function isSupportedBrowser(userAgent: string, webKitReady: () => boolean): boolean {
  const ios = /\b(?:iPhone|iPad|iPod|CriOS|FxiOS|EdgiOS)\b/i.test(userAgent);
  if (!ios) {
    if (/\b(?:Chrome|Chromium)\/\d+/.test(userAgent)) return true;
    if (/\bGecko\/\d+/.test(userAgent) && /\bFirefox\/\d+/.test(userAgent)) return true;
  }
  const webKit =
    /\bAppleWebKit\//.test(userAgent) && (ios || /\bVersion\/\d+.*\bSafari\//.test(userAgent));
  return webKit && webKitReady();
}
