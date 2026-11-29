import { describe, expect, test } from 'bun:test';
import { isSupportedBrowser } from '../src/browser-support';

const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/';
const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/';
const safari = `${mac}605.1.15 (KHTML, like Gecko) Version/26.6 Safari/605.1.15`;
const iosChrome = `${iphone}605.1.15 (KHTML, like Gecko) CriOS/150.0 Mobile/15E148 Safari/604.1`;
const chrome = `${mac}537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Safari/537.36`;
const firefox = 'Mozilla/5.0 (X11; Linux x86_64; rv:150.0) Gecko/20100101 Firefox/150.0';

describe('browser support', () => {
  test('accepts Chromium and Firefox without asking for WebKit features', () => {
    for (const userAgent of [chrome, firefox])
      expect(isSupportedBrowser(userAgent, () => false)).toBe(true);
  });
  test('judges Safari and iOS browsers by their features', () => {
    for (const userAgent of [safari, iosChrome]) {
      expect(isSupportedBrowser(userAgent, () => true)).toBe(true);
      expect(isSupportedBrowser(userAgent, () => false)).toBe(false);
    }
  });
  test('warns in unknown engines', () => {
    expect(isSupportedBrowser('curl/8.0', () => true)).toBe(false);
  });
});
