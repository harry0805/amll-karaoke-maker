// Run on macOS with FFmpeg, Playwright WebKit, and the Vite dev server.
import { strict as assert } from 'node:assert';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { webkit } from 'playwright';
import { defaults } from '../src/settings';

const origin = process.argv[2] || 'http://127.0.0.1:3211';
const dir = await mkdtemp(join(tmpdir(), 'webkit-outline-'));
const ttml = `<tt xmlns="http://www.w3.org/ns/ttml"><body><div><p begin="0s" end="1.4s"><span begin="0s" end="0.7s">Golden </span><span begin="0.7s" end="1.4s">gypsy words</span></p></div></body></tt>`;
const settings = { ...defaults, fontSize: 4.4, textColor: '#ffd45a', outlineColor: '#ff0088' };
const width = 640;
const height = 360;
const fps = 24;

async function ffmpeg(args: string[]) {
  const child = Bun.spawn(['ffmpeg', '-v', 'error', ...args], {
    stdout: 'pipe',
    stderr: 'inherit',
  });
  const bytes = await new Response(child.stdout).bytes();
  assert.equal(await child.exited, 0);
  return bytes;
}

try {
  const source = join(dir, 'source.mp4');
  await ffmpeg([
    '-f',
    'lavfi',
    '-i',
    `color=c=0x285078:s=${width}x${height}:r=${fps}:d=2`,
    '-c:v',
    'libx264',
    '-pix_fmt',
    'yuv420p',
    source,
  ]);
  const sourceBytes = Array.from(await Bun.file(source).bytes());
  // A persistent WebKit context provides the file-backed storage export requires.
  const context = await webkit.launchPersistentContext(join(dir, 'profile'), {
    viewport: { width, height },
    deviceScaleFactor: 1,
  });
  try {
    const page = context.pages()[0] ?? (await context.newPage());
    await page.route('**/test-config/outline/config', (route) =>
      route.fulfill({ json: { ttml, settings } }),
    );
    await page.goto(`${origin}/render?job=outline`);
    await page.waitForFunction(() => window.rendererReady || window.rendererError);
    assert.equal(await page.evaluate(() => window.rendererError), undefined);
    assert.equal(await page.evaluate(() => navigator.vendor), 'Apple Computer, Inc.');

    for (const outlineWidth of [5, 0]) {
      const bytes = await page.evaluate(
        async ({ sourceBytes, ttml, settings }) => {
          const { exportVideo } = window as typeof window & {
            exportVideo: typeof import('../src/browser-export').exportVideo;
          };
          const result = await exportVideo({
            video: new Blob([new Uint8Array(sourceBytes)], { type: 'video/mp4' }),
            ttml,
            settings,
            preview: document.createElement('canvas'),
            signal: new AbortController().signal,
            onProgress() {},
          });
          return Array.from(new Uint8Array(await result.file.arrayBuffer()));
        },
        { sourceBytes, ttml, settings: { ...settings, outlineWidth } },
      );
      const output = join(dir, `outline-${outlineWidth}.mp4`);
      await Bun.write(output, new Uint8Array(bytes));
      const rgb = await ffmpeg(['-i', output, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']);
      const frameSize = width * height * 3;
      assert.equal(rgb.length, 2 * fps * frameSize);
      for (let frame = 0; frame < 2 * fps; frame++) {
        let pink = 0;
        let white = 0;
        const end = (frame + 1) * frameSize;
        for (let i = frame * frameSize; i < end; i += 3) {
          const [r, g, b] = [rgb[i]!, rgb[i + 1]!, rgb[i + 2]!];
          if (r > 120 && g < 90 && b > 50) pink++;
          if (r > 240 && g > 240 && b > 240) white++;
        }
        const label = `${outlineWidth}% outline at frame ${frame}`;
        assert(white < 20, `${label} flashed white (${white} pixels)`);
        if (outlineWidth === 0) assert.equal(pink, 0, label);
        else if (frame >= 12 && frame < 33) assert(pink > 20, `${label} lost its outline`);
      }
    }
  } finally {
    await context.close();
  }
  console.log(
    'PASS: WebKit MP4 preserves thin outlines, turns them off at zero, and fades cleanly',
  );
} finally {
  await rm(dir, { recursive: true, force: true });
}
