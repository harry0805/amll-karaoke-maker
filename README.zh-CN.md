# Karaoke Maker

给你自己的 MV 加上 Apple Music 风格的歌词。选好视频，搜一下歌词，调好样式，就能下载带逐字歌词的 MP4。全部在浏览器里完成，视频不会上传。

![Karaoke Maker 演示](docs/showcase.webp)

**[打开 Karaoke Maker](https://karaoke.hproject.xyz)** · [使用方法](#制作第一个视频) · [参与贡献（英文）](docs/CONTRIBUTING.md) · [English](README.md)

## 功能

- **逐字歌词**：由 [AMLL](https://github.com/amll-dev/applemusic-like-lyrics) 渲染，平滑滚动，支持对唱和伴唱。高亮时间跟随歌词文件。
- **歌词搜索**：由 [lrc.red](https://lrc.red) 提供，也可以上传自己的 TTML 文件。
- **样式调整**：字体（可使用自己的字体）、文字和描边颜色、大小、间距、位置，以及同时显示几行歌词。
- **背景遮罩**：颜色、不透明度和高度都可调，画面再亮，歌词也看得清。
- **预设**：保存常用样式，也能导出、导入，分享给别人。
- **中英文界面**。

## 制作第一个视频

请使用 Safari 26 或更高版本，或较新版本的 Chrome、Edge 或 Firefox。在 iPhone 和 iPad 上，系统为 iOS 或 iPadOS 26 或更高版本时，任何浏览器都可以使用。无痕浏览窗口可能无法保存导出视频。

1. [打开应用](https://karaoke.hproject.xyz)，选择视频。
2. 在「歌词」中点击 **搜索歌词**，找到歌曲后点击 **使用 TTML**；也可以点击 **上传歌词** 使用自己的文件。
3. 播放预览，在「设置」中调整样式。如果歌词偏早或偏晚，可在「素材」中调整 **歌词偏移**。
4. 点击 **导出 MP4**，完成前请不要关闭标签页。
5. 在 **已导出的视频** 中下载成品。

### 搜不到歌词怎么办

如果搜不到这首歌，或者歌词时间和你的录音版本对不上，可以用 [AMLL TTML Tool](https://tool.amll.dev/) 制作或修改 TTML 文件，再上传。Karaoke Maker 只使用歌词文件里的时间信息，不会识别音频、自动对齐歌词，也不会去除人声。

## 隐私

视频和歌词文件只在浏览器里处理，不会上传。搜索歌词时，搜索内容会发送到 lrc.red。网站使用 PostHog 做匿名使用统计和会话回放；回放会遮盖文字和输入内容，并排除预览画面、文件名、歌词和已导出的视频。

## 反馈与贡献

遇到 bug 或有新想法？欢迎[提交 issue](https://github.com/harry0805/amll-karaoke-maker/issues)，中文、英文都可以。如果是导出问题，请附上浏览器及其版本和错误信息；方便的话，也可以附上视频和歌词文件，或能复现问题的片段。

欢迎贡献代码和文档，本地开发和提交 PR 的方法见[贡献指南](docs/CONTRIBUTING.md)（英文）。

## 致谢

- 歌词由 [Apple Music-like Lyrics（AMLL）](https://github.com/amll-dev/applemusic-like-lyrics) 渲染。
- 歌词搜索及歌词来自 [lrc.red](https://lrc.red)，遵循其 [API 条款](https://lrc.red/api)。
- 内置字体附带各自的[许可证](public/fonts/README.md)。

## 许可证

[AGPL-3.0](LICENSE)。AMLL 同样采用 AGPL-3.0 授权，依赖的许可说明见[贡献指南](docs/CONTRIBUTING.md#dependency-licenses)。
