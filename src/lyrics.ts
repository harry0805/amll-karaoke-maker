import { randomUUID } from './uuid';
import { LocalizedError } from './messages';
import { customFontName, loadLyricFont, lyricFontCSS, setStageFontCSS } from './font-runtime';
import { backgroundGradient } from './background-gradient';
import { type LyricLine } from '@applemusic-like-lyrics/core';
import { KaraokePlayer } from './karaoke-player';
import { FlatMotion } from './flat-motion';
import { dilationMarkup, setDilation } from './outline-filter';
import { isSinging } from './lyric-window';
import { LYRIC_FADE_MS, lyricFadeOpacity } from './lyric-motion';
import { parseTTML } from '@applemusic-like-lyrics/ttml';
import { fonts, type SettingsSnapshot } from './settings';

const LINE_FADE_MS = LYRIC_FADE_MS;
// The lead-in eases the whole stage in and is unrelated to how fast a finished
// vocal leaves, so tuning the exit fade must not shorten it.
const INTRO_FADE_MS = 250;

// Every iOS browser is WebKit too, and reports the same vendor.
function isWebKit(): boolean {
  return navigator.vendor === 'Apple Computer, Inc.';
}

export function parseLyrics(text: string): LyricLine[] {
  const xml = new DOMParser().parseFromString(text, 'application/xml');
  if (xml.querySelector('parsererror') || xml.documentElement.localName !== 'tt')
    throw new LocalizedError('lyrics.thisIsNotAValidTTMLDocument');
  // AMLL 1.0 requires Apple line keys, though ordinary TTML does not.
  // Add missing keys to the in-memory document so those files work too.
  const itunes = 'http://music.apple.com/lyric-ttml-internal';
  const paragraphs = Array.from(xml.getElementsByTagNameNS('*', 'p'));
  const keys = new Set(paragraphs.map((p) => p.getAttributeNS(itunes, 'key')));
  let nextKey = 0;
  for (const paragraph of paragraphs) {
    if (paragraph.getAttributeNS(itunes, 'key')) continue;
    let key: string;
    do {
      key = `karaoke-${nextKey++}`;
    } while (keys.has(key));
    keys.add(key);
    paragraph.setAttributeNS(itunes, 'itunes:key', key);
  }
  const lines = parseTTML(new XMLSerializer().serializeToString(xml)).lines;
  // The parser defaults missing timestamps to zero. Untimed text must not be
  // accepted as a usable lyric file merely because it has <p> elements.
  if (
    !lines.length ||
    !lines.some(
      (line) => line.endTime > line.startTime && line.words.some((word) => word.word.trim()),
    )
  )
    throw new LocalizedError('lyrics.noTimedLyricsFoundInThisTTML');
  for (const line of lines) {
    if (
      !Number.isFinite(line.startTime) ||
      !Number.isFinite(line.endTime) ||
      line.endTime < line.startTime ||
      line.startTime < 0
    )
      throw new LocalizedError('lyrics.tTMLContainsInvalidLineTiming');
    for (const word of line.words)
      if (
        !Number.isFinite(word.startTime) ||
        !Number.isFinite(word.endTime) ||
        word.endTime < word.startTime
      )
        throw new LocalizedError('lyrics.tTMLContainsInvalidWordTiming');
  }
  return lines;
}

export class Lyrics {
  player = new KaraokePlayer();
  private flatMotion = isWebKit() ? new FlatMotion(this.player.getElement()) : undefined;
  settings: SettingsSnapshot;
  private previous = -1;
  private fontText = '';
  private fontGeneration = 0;
  private loadGeneration = 0;
  private disposed = false;
  private videoTime = 0;
  private lineEnds = new WeakMap<object, number>();
  private fadePositions = new WeakMap<object, number>();
  private fadeBases = new WeakMap<HTMLElement, number>();
  private outlineId = `lyric-outline-${randomUUID()}`;
  private outlineFilter: SVGFilterElement;
  private outlineFlood: SVGFEFloodElement;
  private outlineSVG: SVGSVGElement;
  private resizeObserver: ResizeObserver;
  private outlineFrame = 0;
  private duetOutlineId = `${this.outlineId}-duet`;
  private duetOutlineFilter: SVGFilterElement;
  private duetOutlineFlood: SVGFEFloodElement;
  constructor(
    private stage: HTMLElement,
    private container: HTMLElement,
    settings: SettingsSnapshot,
  ) {
    this.settings = settings;
    // Apply the outline after the words have been masked and animated. A text
    // stroke on the spans themselves is clipped by their individual masks.
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('width', '0');
    svg.setAttribute('height', '0');
    svg.style.position = 'absolute';
    svg.setAttribute('aria-hidden', 'true');
    svg.innerHTML = `<defs><filter id="${this.outlineId}" x="-20%" y="-50%" width="140%" height="200%" color-interpolation-filters="sRGB">${dilationMarkup(this.outlineScale(), isWebKit())}<feFlood result="color"/><feComposite in="color" in2="expanded" operator="in" result="outline"/><feMerge><feMergeNode in="outline"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>`;
    this.outlineFilter = svg.querySelector('filter')!;
    this.outlineFlood = svg.querySelector('feFlood')!;
    const duetFilter = this.outlineFilter.cloneNode(true) as SVGFilterElement;
    duetFilter.id = this.duetOutlineId;
    svg.querySelector('defs')!.append(duetFilter);
    this.duetOutlineFilter = duetFilter;
    this.duetOutlineFlood = duetFilter.querySelector('feFlood')!;
    stage.append(svg);
    this.outlineSVG = svg;
    this.resizeObserver = new ResizeObserver(() => {
      if (!this.outlineFrame)
        this.outlineFrame = requestAnimationFrame(() => {
          this.outlineFrame = 0;
          this.updateOutline();
        });
    });
    this.resizeObserver.observe(stage);
    container.append(this.player.getElement());
    this.player.setEnableBlur(false);
    // Leave a small inset for the edge fade and word movement, with upcoming
    // lines below the earliest active line instead of centering the group.
    this.player.setAlignPosition(0.08);
    this.player.setAlignAnchor('top');
    this.player.setWordFadeWidth(0.5);
    this.player.setEnableSpring(true);
    this.player.setEnableScale(true);
    this.player.resume();
    this.configure(settings);
  }
  dispose() {
    this.disposed = true;
    this.fontGeneration++;
    this.resizeObserver.disconnect();
    cancelAnimationFrame(this.outlineFrame);
    this.player.dispose();
    this.outlineSVG.remove();
  }
  private configured = false;
  configure(settings: SettingsSnapshot) {
    const previous = this.settings;
    const layoutChanged =
      !this.configured ||
      (
        [
          'font',
          'fontSize',
          'lineSpacing',
          'height',
          'bottom',
          'horizontalMargin',
          'visibleLines',
          'keepScrollNearEnd',
        ] as const
      ).some((key) => settings[key] !== previous[key]);
    const outlineChanged =
      !this.configured ||
      (
        [
          'fontSize',
          'outlineWidth',
          'outlineColor',
          'duetOutlineWidth',
          'duetOutlineColor',
          'useDuetColors',
        ] as const
      ).some((key) => settings[key] !== previous[key]);
    this.settings = settings;
    this.updateIntro();
    const container = this.stage.querySelector<HTMLElement>('#lyrics')!;
    if (!this.configured) container.style.height = `${settings.height || 100}%`;
    container.style.bottom = `${settings.bottom}%`;
    container.style.left = `${settings.horizontalMargin}%`;
    container.style.width = `${100 - 2 * settings.horizontalMargin}%`;
    this.player.configureViewport(this.stage, container, settings);
    this.player.getElement().style.setProperty('--amll-lp-font-size', `${settings.fontSize}cqh`);
    this.player.getElement().style.setProperty('--line-spacing', String(settings.lineSpacing));
    this.player.getElement().style.setProperty('--amll-lp-color', settings.textColor);
    this.player
      .getElement()
      .style.setProperty(
        '--duet-color',
        settings.useDuetColors ? settings.duetColor : settings.textColor,
      );
    container.style.fontFamily = fonts[settings.font];
    if (outlineChanged) this.updateOutline();
    this.stage.style.setProperty('--shade-background', backgroundGradient(settings));
    this.stage.style.setProperty('--shade-height', `${settings.shadeHeight}%`);
    if (layoutChanged) void this.player.calcLayout(true, true);
    this.configured = true;
  }
  /** Pixels per CSS pixel of what the stage is drawn to. */
  private outlineScale(): number {
    // Export snapshots are drawn at the video's own size.
    return this.stage.classList.contains('export-stage') ? 1 : devicePixelRatio;
  }
  private updateIntro() {
    // Gate only the offset lead-in, not the gap before the first sung line.
    // Keep the unclamped time so a delayed timeline can remain hidden.
    const time = this.videoTime - this.settings.offset;
    const progress =
      this.settings.showLyricsBeforeStart || this.settings.offset <= 0
        ? 1
        : Math.min(1, Math.max(0, time / INTRO_FADE_MS));
    this.container.style.opacity = String(progress * progress * (3 - 2 * progress));
  }
  private updateOutline() {
    // Build and measure upcoming lines well below the clipped lyric viewport,
    // before their springs carry them across its lower edge.
    this.player.setOverscanPx(Math.max(300, this.stage.clientHeight * 2));
    // CSS text stroke straddles a glyph edge. Dilation grows outward only.
    const radius =
      (((this.stage.clientHeight * this.settings.fontSize) / 100) * this.settings.outlineWidth) /
      200;
    const outlined = setDilation(this.outlineFilter, radius, this.outlineScale(), isWebKit());
    this.outlineFlood.setAttribute('flood-color', this.settings.outlineColor);
    this.player
      .getElement()
      .style.setProperty('--lyric-outline-filter', outlined ? `url(#${this.outlineId})` : 'none');
    const duetRadius =
      (((this.stage.clientHeight * this.settings.fontSize) / 100) *
        (this.settings.useDuetColors
          ? this.settings.duetOutlineWidth
          : this.settings.outlineWidth)) /
      200;
    const duetOutlined = setDilation(
      this.duetOutlineFilter,
      duetRadius,
      this.outlineScale(),
      isWebKit(),
    );
    this.duetOutlineFlood.setAttribute(
      'flood-color',
      this.settings.useDuetColors ? this.settings.duetOutlineColor : this.settings.outlineColor,
    );
    this.player
      .getElement()
      .style.setProperty(
        '--duet-outline-filter',
        duetOutlined ? `url(#${this.duetOutlineId})` : 'none',
      );
  }
  async refreshFont() {
    const generation = ++this.fontGeneration;
    const font = this.settings.font;
    await loadLyricFont(font, this.fontText);
    const css = font === 'custom' && !customFontName() ? '' : await lyricFontCSS(font);
    if (this.disposed || generation !== this.fontGeneration) return;
    setStageFontCSS(this.stage, css);
    await this.player.calcLayout(true, true);
    if (this.disposed || generation !== this.fontGeneration) return;
    // Recalculate word widths and masks even when the line box has not resized.
    // Rebuilding the word elements loses their masks until a resize is delivered.
    this.player.setWordFadeWidth(0.5);
    await this.frame(this.videoTime, 0, true);
  }
  clear() {
    this.loadGeneration++;
    this.fontGeneration++;
    this.fontText = '';
    this.previous = -1;
    this.player.intervals = [];
    this.flatMotion?.clear();
    this.player.setLyricLines([]);
    this.player.update(0);
  }
  async load(text: string) {
    const generation = ++this.loadGeneration;
    const lines = parseLyrics(text);
    this.fontText = lines
      .flatMap((line) => [
        line.words.map((word) => word.word).join(''),
        line.translatedLyric,
        line.romanLyric,
      ])
      .join(' ');
    await this.refreshFont();
    if (this.disposed || generation !== this.loadGeneration) return lines;
    // Initialize AMLL at the same effective timeline position as the first
    // rendered frame. Passing zero here and applying a negative offset on the
    // next call makes AMLL enter an already-playing first line after layout,
    // which briefly disturbs its scale animation.
    const initialTime = Math.max(0, -this.settings.offset);
    this.flatMotion?.clear();
    this.player.setLyricLines(lines, initialTime);
    // AMLL may extend a line to match background vocals or transitions. Hide
    // at its own final sung word, falling back to line timing for empty lines.
    this.lineEnds = new WeakMap();
    this.fadePositions = new WeakMap();
    this.fadeBases = new WeakMap();
    let index = 0;
    const sungEnd = (line: LyricLine) => {
      const words = line.words.filter((word) => word.word.trim());
      return words.length ? Math.max(...words.map((word) => word.endTime)) : line.endTime;
    };
    const interval = (line: LyricLine) => {
      const words = line.words.filter((word) => word.word.trim());
      // Line-timed lyrics sometimes use a placeholder word at 0..0.
      const placeholder =
        words.length === 1 && words[0]!.startTime === 0 && words[0]!.endTime === 0;
      return {
        start:
          words.length && !placeholder
            ? Math.min(...words.map((word) => word.startTime))
            : line.startTime,
        end: placeholder ? line.endTime : sungEnd(line),
      };
    };
    this.player.intervals = [];
    for (const group of this.player.currentLyricGroups) {
      const source = lines[index++]!;
      const main = interval(source);
      const background = group.bgLine ? interval(lines[index++]!) : undefined;
      this.lineEnds.set(group.mainLine, main.end);
      if (group.bgLine && background) this.lineEnds.set(group.bgLine, background.end);
      this.player.intervals.push({ main, background, backgroundOnly: source.isBG });
    }
    await document.fonts.ready;
    // Deferred resize delivery needs time to measure newly built offscreen
    // lines too. Settle their geometry before capturing the first frame.
    for (let pass = 0; pass < 3; pass++) {
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      );
      await this.player.calcLayout(true, true);
      this.player.update(0);
    }
    await this.player.calcLayout(true, true);
    this.previous = -1;
    await this.frame(0, 0, true);
    return lines;
  }
  async frame(videoTime: number, delta: number, seek = false) {
    this.videoTime = videoTime;
    this.updateIntro();
    const time = Math.max(0, videoTime - this.settings.offset);
    const jump =
      seek || this.previous < 0 || time < this.previous || Math.abs(time - this.previous) > 250;
    this.player.setCurrentTime(time, jump);
    if (jump) await this.player.calcLayout(true, true);
    this.player.update(Math.min(100, delta));
    const groups = this.player.currentLyricGroups;
    // KaraokePlayer keeps excluded upcoming lines below the viewport. Only
    // finished lines fade here, using media time for preview/export parity.
    groups.forEach((group, index) => {
      const interval = this.player.intervals[index];
      for (const line of [group.mainLine, group.bgLine]) {
        if (!line) continue;
        const end = this.lineEnds.get(line) ?? line.getLine().endTime;
        const element = (line as typeof line & { getElement(): HTMLElement }).getElement();
        const start =
          (line === group.mainLine ? interval?.main.start : interval?.background?.start) ??
          line.getLine().startTime;
        // Line-synced lyrics have plain text instead of AMLL's word masks.
        // Give upcoming vocals the same dim fill, using each vocal's own timing.
        element.classList.toggle(
          'karaoke-line-inactive',
          this.player._getIsNonDynamic() && time < start,
        );
        // Use media time, not a CSS transition or wall clock, so seeking and
        // offline exports produce the same fade without delaying scrolling.
        const progress = Math.min(1, Math.max(0, (time - end) / LINE_FADE_MS));
        const opacity = lyricFadeOpacity(progress);
        element.style.translate = '';
        element.style.scale = '';
        element.style.transformOrigin = '';
        const top = element.getBoundingClientRect().top;
        if (progress === 0 || jump || !this.fadePositions.has(line))
          this.fadePositions.set(line, top);
        if (progress > 0 && progress < 1) {
          // Freeze the outgoing vocal in screen space even when its group still
          // has a singing background and the remaining rows are moving.
          element.style.translate = `0 ${this.fadePositions.get(line)! - top}px`;
          element.style.transformOrigin = `top ${line.getLine().isDuet ? 'right' : 'left'}`;
          element.style.scale = String(1 - (1 - opacity) * 0.04);
        }
        // Not a filter: Safari's export snapshot draws an outlined child of a
        // filter that fades as a solid box. Scale the line's own opacity, since
        // AMLL dims background vocals with a stylesheet rule.
        if (progress > 0) {
          let base = this.fadeBases.get(element);
          if (base === undefined) {
            element.style.opacity = '';
            base = Number(getComputedStyle(element).opacity);
            this.fadeBases.set(element, base);
          }
          element.style.opacity = String(base * opacity);
        } else {
          element.style.opacity = '';
          this.fadeBases.delete(element);
        }
        element.style.visibility = progress < 1 ? 'visible' : 'hidden';
      }
    });
    // AMLL uses Web Animations for word fills. Freeze them at the media time,
    // including during offline export, while its springs advance by frame delta.
    this.player.currentLyricGroups.forEach((group, index) => {
      const interval = this.player.intervals[index];
      if (
        (time >= group.startTime && time < group.endTime) ||
        isSinging(interval?.main, time) ||
        isSinging(interval?.background, time)
      )
        group.enable(time, false);
      // AMLL derives mask contrast from scale. Backgrounds start at 75%, and
      // have no contrast until they reach 97%, hiding early sung words. Keep
      // their fill readable while the original entrance/scale animation runs.
      if (group.bgLine && isSinging(interval?.background, time)) {
        const element = group.bgLine.getElement();
        element.style.setProperty('--bright-mask-alpha', '1');
        element.style.setProperty('--dark-mask-alpha', '0.4');
      }
    });
    for (const animation of this.player.getElement().getAnimations({ subtree: true }))
      animation.pause();
    this.flatMotion?.update();
    this.previous = time;
  }
}
