import { LocalizedError } from './messages';
import { initializeCustomFont, requireCustomFont } from './font-runtime';
import {
  ALL_FORMATS,
  BlobSource,
  StreamTarget,
  Conversion,
  EncodedAudioPacketSource,
  EncodedPacketSink,
  Input,
  Mp4OutputFormat,
  Output,
  VideoSample,
} from 'mediabunny';
import { snapshotLyrics } from './lyric-snapshot';
export { snapshotLyrics };
import { Lyrics } from './lyrics';
import type { SettingsSnapshot } from './settings';
import { writeStoredExport, type StoredExport } from './export-storage';
import { isLimitedRec709, packRec709Frame } from './rec709-frame';
import { createRec709Packer } from './rec709-gpu';
import { drawVideoSample, encoderMislabelsRange } from './encoder-color';

export interface ExportProgress {
  frames: number;
  time: number;
  duration: number;
  finishing: boolean;
  fps: number;
}

/** Browser-only, frame-timed export. No uploads, screen capture or real-time recording. */
interface ExportOptions {
  video: Blob;
  ttml: string;
  settings: SettingsSnapshot;
  preview: HTMLCanvasElement;
  signal: AbortSignal;
  onProgress: (progress: ExportProgress) => void;
  name?: string;
}
export async function exportVideo(options: ExportOptions): Promise<StoredExport> {
  if (options.settings.font === 'custom') {
    await initializeCustomFont().catch(() => {});
    requireCustomFont(options.settings.font);
  }
  return writeStoredExport(options.name || 'karaoke.mp4', options.signal, (stream) =>
    renderToFile(options, stream),
  );
}

async function renderToFile(
  options: ExportOptions,
  stream: FileSystemWritableFileStream,
): Promise<void> {
  const { signal, preview, onProgress } = options;
  signal.throwIfAborted();
  if (
    !isSecureContext ||
    typeof VideoEncoder === 'undefined' ||
    typeof VideoDecoder === 'undefined'
  ) {
    throw new LocalizedError('browserExport.browserRenderingNeedsWebCodecsOpenThisSite');
  }
  const input = new Input({
    source: new BlobSource(options.video, { maxCacheSize: 8 * 1024 ** 2 }),
    formats: ALL_FORMATS,
  });
  // Write regular MP4 chunks immediately, then seek back to update headers.
  // In-memory fast start would retain the entire movie despite a disk target.
  const output = new Output({
    format: new Mp4OutputFormat({ fastStart: false }),
    target: new StreamTarget(stream, { chunked: true, chunkSize: 1024 ** 2 }),
  });
  let conversion: Conversion | undefined;
  let lyrics: Lyrics | undefined;
  let canvas: HTMLCanvasElement | undefined;
  let rec709Packer: ReturnType<typeof createRec709Packer> = null;
  let audioPackets: AsyncGenerator<import('mediabunny').EncodedPacket, void, unknown> | undefined;
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-100000px;top:0;pointer-events:none;';
  host.setAttribute('aria-hidden', 'true');
  const cancel = () => {
    void conversion?.cancel().catch(() => {});
  };
  signal.addEventListener('abort', cancel);
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track || !(await track.canDecode()))
      throw new LocalizedError('browserExport.thisBrowserCannotDecodeTheSourceVideo');
    const width = Math.ceil((await track.getDisplayWidth()) / 2) * 2;
    const height = Math.ceil((await track.getDisplayHeight()) / 2) * 2;
    const sourceColor = await track.getColorSpace();
    const preserveRec709 = isLimitedRec709(sourceColor);
    // WebKit may also pick a BT.601 matrix for small canvases while labelling it
    // BT.709, so give it the same ready-made Rec.709 samples for every source.
    const mislabelsRange = await encoderMislabelsRange();
    const packSamples = preserveRec709 || mislabelsRange;
    const duration = await input.computeDuration();
    // Screen recordings store a frame only when the picture changes, leaving
    // gaps of a second or more. Lyrics keep moving at the source's usual rate.
    const { bestGuessFrameRate } = await track.computeFrameRateMetrics();
    const frameInterval = 1 / Math.min(60, Math.max(24, bestGuessFrameRate || 30));
    const audioTrack = await input.getPrimaryAudioTrack();
    const copyAudio = audioTrack && (await audioTrack.getCodec()) === 'aac';
    if (audioTrack && !copyAudio) {
      throw new LocalizedError('browserExport.browserRenderingSupportsAACAudioOrVideo');
    }
    const audioSource = copyAudio ? new EncodedAudioPacketSource('aac') : undefined;
    if (audioSource) output.addAudioTrack(audioSource);
    const decoderConfig = audioTrack ? await audioTrack.getDecoderConfig() : undefined;
    const audioEnd = audioTrack ? await audioTrack.computeDuration() : 0;
    audioPackets = audioTrack ? new EncodedPacketSink(audioTrack).packets() : undefined;
    let nextAudio = await audioPackets?.next();
    const copyAudioUntil = async (time: number) => {
      while (audioSource && nextAudio && !nextAudio.done && nextAudio.value.timestamp <= time) {
        signal.throwIfAborted();
        const packet = nextAudio.value;
        if (packet.timestamp >= audioEnd) break;
        // Exclude non-presented AAC priming packets before time zero.
        if (packet.timestamp + packet.duration > 0) {
          const timestamp = Math.max(0, packet.timestamp);
          const end = Math.min(audioEnd, packet.timestamp + packet.duration);
          await audioSource.add(packet.clone({ timestamp, duration: end - timestamp }), {
            decoderConfig: decoderConfig!,
          });
        }
        nextAudio = await audioPackets!.next();
      }
    };
    signal.throwIfAborted();
    const stage = document.createElement('div');
    stage.className = 'export-stage';
    stage.style.cssText = `position:relative;width:${width}px;height:${height}px;overflow:hidden;container-type:size;`;
    stage.innerHTML = '<div id="shade"></div><div id="lyrics"></div>';
    host.append(stage);
    document.body.append(host);
    lyrics = new Lyrics(stage, stage.querySelector<HTMLElement>('#lyrics')!, options.settings);
    await lyrics.load(options.ttml);
    canvas = document.createElement('canvas');
    canvas.width = preview.width = width;
    canvas.height = preview.height = height;
    if (packSamples) rec709Packer = createRec709Packer(width, height);
    const context = canvas.getContext('2d', {
      alpha: false,
      willReadFrequently: packSamples && !rec709Packer,
    })!;
    const previewContext = preview.getContext('2d', { alpha: false })!;
    let previous = 0;
    let frames = 0;
    let renderStarted = 0;
    const renderFps = () => (frames * 1000) / Math.max(1, performance.now() - renderStarted);
    const renderFrame = async (sample: VideoSample, timestamp: number, frameDuration: number) => {
      signal.throwIfAborted();
      // Bound audio lead to one second instead of queuing the whole song.
      await copyAudioUntil(timestamp + 1);
      await lyrics!.frame(timestamp * 1000, frames ? (timestamp - previous) * 1000 : 0);
      const overlay = await snapshotLyrics(stage);
      signal.throwIfAborted();
      await drawVideoSample(sample, context, width, height, sourceColor.matrix);
      context.drawImage(overlay, 0, 0);
      previewContext.drawImage(canvas!, 0, 0);
      previous = timestamp;
      onProgress({
        frames: ++frames,
        time: timestamp,
        duration,
        finishing: false,
        fps: renderFps(),
      });
      // Encoding the RGB canvas directly lets WebCodecs choose full-range sRGB.
      // Give it actual limited-range samples when the source uses limited Rec.709.
      if (!packSamples) return new VideoSample(canvas!, { timestamp, duration: frameDuration });
      if (rec709Packer) {
        const packed = rec709Packer.pack(canvas!, timestamp, frameDuration);
        if (packed) return packed;
        rec709Packer.dispose();
        rec709Packer = null;
      }
      return packRec709Frame(context, timestamp, frameDuration);
    };
    conversion = await Conversion.init({
      input,
      output,
      composable: true,
      tracks: 'primary',
      trim: { start: 0, end: duration },
      video: {
        codec: 'avc',
        width,
        height,
        fit: 'fill',
        allowRotationMetadata: false,
        correctColorSpace: mislabelsRange
          ? (reported) => ({
              ...reported,
              transfer: preserveRec709 ? 'bt709' : reported.transfer,
              fullRange: false,
            })
          : undefined,
        // Omit frameRate to retain each original sample's timing, including VFR.
        // A longer gap gets evenly spaced frames that repeat the background.
        async *process(sample) {
          const count =
            sample.duration >= frameInterval * 1.5
              ? Math.round(sample.duration / frameInterval)
              : 1;
          for (let i = 0; i < count; i++)
            yield await renderFrame(
              sample,
              sample.timestamp + (sample.duration * i) / count,
              sample.duration / count,
            );
        },
      },
      audio: { discard: true },
    });
    // Conversion otherwise permits silently dropping an unsupported audio track.
    if (
      !conversion.isValid ||
      conversion.discardedTracks.some(({ track }) => track !== audioTrack || !audioSource)
    ) {
      throw new LocalizedError('browserExport.thisBrowserCannotEncodeThisVideoOr');
    }
    signal.throwIfAborted();
    conversion.onProgress = (progress) => {
      if (progress === 1)
        onProgress({ frames, time: duration, duration, finishing: true, fps: renderFps() });
    };
    await output.start();
    renderStarted = performance.now();
    await conversion.execute();
    await copyAudioUntil(Infinity);
    audioSource?.close();
    signal.throwIfAborted();
    await output.finalize();
    signal.throwIfAborted();
  } finally {
    signal.removeEventListener('abort', cancel);
    if (output.state !== 'finalized' && output.state !== 'canceled') {
      await conversion?.cancel().catch(() => {});
      await output.cancel().catch(() => {});
    }
    await audioPackets?.return().catch(() => {});
    input.dispose();
    lyrics?.dispose();
    host.remove();
    rec709Packer?.dispose();
    if (canvas) canvas.width = canvas.height = 0;
  }
}
