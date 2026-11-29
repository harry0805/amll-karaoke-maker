# Karaoke Maker

Turn a music video and timed lyrics into a karaoke video, right in your browser. Add animated lyrics, make them your own, and download the finished MP4. Your video and lyrics stay on your device.

https://github.com/user-attachments/assets/c5586ff8-3da9-497f-8fe1-5d05fd68dc07

**[Open Karaoke Maker](https://karaoke.hproject.xyz)** · [Getting started](#make-your-first-video) · [Contribution guide](docs/CONTRIBUTING.md)

## Make it look the way you want

- Animated lyrics with smooth scrolling, word-by-word highlighting, powered by [AMLL](https://github.com/amll-dev/applemusic-like-lyrics). Word highlighting follows the timing in your lyrics file.
- Customize fonts and styling in the preview, set text colors and outlines, and adjust size, spacing, and placement.
- A shaded background with adjustable color, opacity, height to keep lyrics readable over your video.
- Reusable settings presets. Save a style for your next video, and ability to export and import presets to share it.

Everything runs on your device. There is no video upload or video editor to install.

## Make your first video

Use Safari 26 or later, a recent Chromium-based browser, such as Chrome or Edge, or Firefox. On iPhone and iPad, every browser needs iOS or iPadOS 26 or later. The app shows a warning in other browsers because preview and video rendering may have issues. Export also depends on your browser's codec support, and private windows may not be able to save renders.

1. [Open the app](https://karaoke.hproject.xyz) and choose your video.
2. In Lyrics, **Search lyrics** by song title or artist, then **Use TTML**, or **Upload lyrics** from your device. TTML tells when each line or word is being sung.
3. Play it and adjust the style in the settings panel.
4. Click **Render MP4** and let the magic happen.
5. Download your video from **Saved exports**.

Lyric search is powered by [lrc.red](https://lrc.red). Search results link to each song's source page, and downloaded TTML is validated before selection. Your search is sent to lrc.red; your video stays on your device. Check that the recording and timing match your video.

You can also use [AMLL TTML Tool](https://tool.amll.dev/) to create or edit a lyrics file, then bring it here. Karaoke Maker uses the timing you provide; it does not transcribe songs or automatically time the words.

## Help improve Karaoke Maker

Found a problem or have an idea? [Open an issue](https://github.com/harry0805/amll-karaoke-maker/issues). For rendering problems, include your browser info, the original video and lyrics files, and any error message the app shows.

Code and documentation contributions are welcome. See the [contribution guide](docs/CONTRIBUTING.md) for local setup and how to submit a pull request.

## Credits

Lyric search and retrieved lyrics are provided by [lrc.red](https://lrc.red), following its [API terms](https://lrc.red/api). Lyrics are rendered with [Apple Music-like Lyrics](https://github.com/amll-dev/applemusic-like-lyrics). Bundled fonts include their [licenses](public/fonts/README.md). Dependency licensing notes are in the [contribution guide](docs/CONTRIBUTING.md#dependency-licenses).
