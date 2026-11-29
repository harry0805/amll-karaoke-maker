import { BufferTarget, CanvasSource, Mp4OutputFormat, Output, VideoSample } from 'mediabunny';

let rangeVerdict: Promise<boolean> | undefined;

/**
 * WebKit's H.264 encoder writes limited-range samples but reports full range, so
 * its exports play washed out. Write a black frame the way an export does, open
 * it in a video element, and compare what is stored with what the encoder
 * claimed. This stops correcting by itself once an encoder reports the truth.
 */
export function encoderMislabelsRange(): Promise<boolean> {
  return (rangeVerdict ??= measureRange().catch(() => {
    rangeVerdict = undefined;
    return false;
  }));
}

async function measureRange(): Promise<boolean> {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  canvas.getContext('2d', { alpha: false });
  let claimsFullRange = false;
  const target = new BufferTarget();
  const output = new Output({ format: new Mp4OutputFormat(), target });
  const source = new CanvasSource(canvas, {
    codec: 'avc',
    bitrate: 1e6,
    // Mark the file full range so a player shows the samples as stored.
    correctColorSpace: (reported) => {
      claimsFullRange = reported.fullRange === true;
      return { ...reported, fullRange: true };
    },
  });
  output.addVideoTrack(source);
  await output.start();
  await source.add(0, 1 / 30);
  await output.finalize();
  if (!claimsFullRange) return false;
  const black = await displayedLevel(new Blob([target.buffer!], { type: 'video/mp4' }));
  // A hidden tab may not load media. Fall back to the known WebKit behavior.
  if (black === undefined) return navigator.vendor === 'Apple Computer, Inc.';
  return black >= 8; // Limited-range black is stored as 16.
}

/** The brightness a video element shows at the start of a file. Not VideoDecoder:
 * some WebKit decoders convert the range whatever the file says. */
function displayedLevel(file: Blob): Promise<number | undefined> {
  return new Promise((resolve) => {
    const video = document.createElement('video');
    const url = URL.createObjectURL(file);
    const finish = (level?: number) => {
      clearTimeout(timeout);
      video.removeAttribute('src');
      video.load();
      URL.revokeObjectURL(url);
      resolve(level);
    };
    const timeout = setTimeout(finish, 3000);
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.onerror = () => finish();
    video.onloadeddata = () => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 1;
      const context = canvas.getContext('2d', { willReadFrequently: true })!;
      context.drawImage(video, 64, 64, 1, 1, 0, 0, 1, 1);
      const [red, , , alpha] = context.getImageData(0, 0, 1, 1).data;
      finish(alpha ? red : undefined); // Transparent means no frame was drawn.
    };
    video.src = url;
    video.load();
  });
}

/**
 * Draw a decoded frame. WebKit tags decoded BT.601 frames as BT.709, which
 * shifts their colors, so restore the matrix recorded in the source file.
 */
export async function drawVideoSample(
  sample: VideoSample,
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  matrix: VideoMatrixCoefficients | null | undefined,
): Promise<void> {
  const decoded = sample.colorSpace.matrix;
  if (!matrix || !decoded || matrix === decoded) {
    sample.draw(context, 0, 0, width, height);
    return;
  }
  const frame = sample.toVideoFrame();
  try {
    if (!frame.format) {
      sample.draw(context, 0, 0, width, height);
      return;
    }
    const data = new Uint8Array(frame.allocationSize());
    const layout = await frame.copyTo(data);
    const retagged = new VideoSample(
      new VideoFrame(data, {
        format: frame.format,
        codedWidth: frame.visibleRect!.width,
        codedHeight: frame.visibleRect!.height,
        displayWidth: frame.displayWidth,
        displayHeight: frame.displayHeight,
        timestamp: frame.timestamp,
        colorSpace: { ...frame.colorSpace.toJSON(), matrix },
        layout,
      }),
      { rotation: sample.rotation, timestamp: sample.timestamp },
    );
    retagged.draw(context, 0, 0, width, height);
    retagged.close();
  } finally {
    frame.close();
  }
}
