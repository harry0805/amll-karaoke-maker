import {
  ALL_FORMATS,
  BlobSource,
  BufferTarget,
  Conversion,
  Input,
  MP4,
  Mp4OutputFormat,
  Output,
  QTFF,
} from 'mediabunny';

/**
 * Safari cannot play some containers it can still decode, such as MKV. Copy the
 * tracks into an MP4 for the preview; rendering keeps reading the original file.
 */
export async function remuxForPlayback(
  file: Blob,
  signal: AbortSignal,
): Promise<{ video: Blob; start: number } | undefined> {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  let cancel: (() => void) | undefined;
  try {
    const format = await input.getFormat();
    // An MP4 that failed to play has a codec problem that copying cannot fix.
    if (format === MP4 || format === QTFF) return;
    const target = new BufferTarget();
    const output = new Output({ format: new Mp4OutputFormat(), target });
    const conversion = await Conversion.init({
      input,
      output,
      tracks: 'primary',
      // Keep the original timestamps, which lyrics and export follow.
      trim: { start: 0 },
      showWarnings: false,
    });
    if (!conversion.isValid || signal.aborted) return;
    cancel = () => void conversion.cancel().catch(() => {});
    signal.addEventListener('abort', cancel);
    await conversion.execute();
    // The picture may start later than the timeline, as delayed MKVs do.
    const track = await input.getPrimaryVideoTrack();
    return {
      video: new Blob([target.buffer!], { type: 'video/mp4' }),
      start: Math.max(0, (await track?.getFirstTimestamp()) ?? 0),
    };
  } catch {
    return;
  } finally {
    // The listener would otherwise keep the whole converted file in memory.
    if (cancel) signal.removeEventListener('abort', cancel);
    input.dispose();
  }
}
