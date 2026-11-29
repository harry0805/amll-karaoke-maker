/**
 * Safari drops an SVG filter, which draws the lyric outline, from an element
 * with any GPU-composited descendant, and it composites every transform
 * animation. Run each word's animation on a hidden stand-in and copy the result
 * back to the word as a plain 2D transform. The caller pauses and seeks the
 * animations as usual, then calls update().
 */
export class FlatMotion {
  private host = document.createElement('div');
  private standIns = new Map<HTMLElement, HTMLElement>();
  constructor(private player: HTMLElement) {
    player.classList.add('karaoke-flat-motion');
    this.host.className = 'karaoke-stand-ins';
    this.host.setAttribute('aria-hidden', 'true');
  }

  update() {
    if (!this.host.isConnected) this.player.append(this.host);
    for (const animation of this.player.getAnimations({ subtree: true })) {
      const effect = animation.effect as KeyframeEffect;
      const word = effect.target as HTMLElement;
      // Word fills animate the mask, which Safari draws correctly.
      if (this.host.contains(word) || !effect.getKeyframes().some((frame) => 'transform' in frame))
        continue;
      let standIn = this.standIns.get(word);
      if (!standIn) {
        standIn = document.createElement('div');
        this.host.append(standIn);
        this.standIns.set(word, standIn);
      }
      effect.target = standIn;
    }
    for (const [word, standIn] of this.standIns) {
      if (!word.isConnected) continue;
      // Keyframe lengths are in em, so resolve them at the word's size.
      standIn.style.fontSize = getComputedStyle(word).fontSize;
      const { transform, textShadow } = getComputedStyle(standIn);
      if (transform === 'none') word.style.transform = '';
      else {
        // A 3D matrix would composite the word again, even when it is flat.
        const { a, b, c, d, e, f } = new DOMMatrixReadOnly(transform);
        word.style.transform = `matrix(${a}, ${b}, ${c}, ${d}, ${e}, ${f})`;
      }
      word.style.textShadow = textShadow === 'none' ? '' : textShadow;
    }
  }

  clear() {
    this.standIns.clear();
    this.host.replaceChildren();
  }
}
