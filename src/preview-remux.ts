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
export async function remuxForPlayback(file: Blob): Promise<Blob | undefined> {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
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
      showWarnings: false,
    });
    if (!conversion.isValid) return;
    await conversion.execute();
    return new Blob([target.buffer!], { type: 'video/mp4' });
  } catch {
    return;
  } finally {
    input.dispose();
  }
}
