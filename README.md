# Karaoke Maker

Add Apple Music-style lyrics to your own music videos. Pick a video, search for the song's lyrics, adjust the style, and download an MP4 with word-by-word lyrics. Everything runs in your browser, so your video is never uploaded.

![Karaoke Maker demo](docs/showcase.webp)

**[Open Karaoke Maker](https://karaoke.hproject.xyz)** · [How to use it](#make-your-first-video) · [Contributing](docs/CONTRIBUTING.md) · [简体中文](README.zh-CN.md)

## Features

- **Word-by-word lyrics** rendered with [AMLL](https://github.com/amll-dev/applemusic-like-lyrics), with smooth scrolling, duets, and background vocals. Highlighting follows the timing in your lyrics file.
- **Lyric search** powered by [lrc.red](https://lrc.red), or upload your own TTML file.
- **Styling** for fonts (including your own), text and outline colors, size, spacing, placement, and how many lines show at once.
- **Background shade** with adjustable color, opacity, and height, so lyrics stay readable over bright scenes.
- **Presets** to reuse a style, with export and import to share it.
- **English and Chinese** interface.

## Make your first video

You'll need Safari 26 or later, or a recent Chrome, Edge, or Firefox. On iPhone and iPad, any browser works on iOS or iPadOS 26 or later. Private windows may not be able to save renders.

1. [Open the app](https://karaoke.hproject.xyz) and choose your video.
2. Under **Lyrics**, choose **Search lyrics**, find your song, and choose **Use TTML**. Or choose **Upload lyrics** to use your own file.
3. Play the preview and adjust the style in **Settings**. If the lyrics are early or late, change **Timing offset** in **Source**.
4. Choose **Render MP4** and keep the tab open until it finishes.
5. Download your video from **Saved renders**.

### If your song isn't found

If search doesn't find your song, or its timing doesn't match your recording, create or fix a TTML file in [AMLL TTML Tool](https://tool.amll.dev/) and upload it. Karaoke Maker uses the timing in your file. It doesn't listen to the song, time the words automatically, or remove vocals.

## Privacy

Your video and lyric files are processed in your browser and never uploaded. When you search for lyrics, your search text is sent to lrc.red. The site uses PostHog for anonymous usage analytics and session replays. Replays mask text and inputs, and leave out the preview, file names, lyrics, and saved renders.

## Feedback and contributing

Found a bug or have an idea? [Open an issue](https://github.com/harry0805/amll-karaoke-maker/issues). For rendering problems, include your browser and its version and the error message. If you can, attach the video and lyrics files, or a short clip that shows the problem.

Code and documentation contributions are welcome. See the [contribution guide](docs/CONTRIBUTING.md) for local setup and how to open a pull request.

## Credits

- Lyrics are rendered with [Apple Music-like Lyrics (AMLL)](https://github.com/amll-dev/applemusic-like-lyrics).
- Lyric search and lyrics come from [lrc.red](https://lrc.red), used under its [API terms](https://lrc.red/api).
- Bundled fonts come with their own [licenses](public/fonts/README.md).

## License

[AGPL-3.0](LICENSE). AMLL is also licensed under the AGPL-3.0. Dependency licensing notes are in the [contribution guide](docs/CONTRIBUTING.md#dependency-licenses).
