/**
 * The part of the lyric outline filter that grows the text's alpha into a result
 * named "expanded".
 *
 * Chromium rounds a feMorphology radius to whole device pixels. WebKit drops the
 * fraction of a CSS pixel instead, so thin outlines lose up to half their width.
 * There, dilate by the whole part and move copies outwards for the rest. WebKit
 * also truncates offsets toward zero, so reach backwards by moving back one CSS
 * pixel and then forward again.
 */
export function dilationMarkup(scale: number, webKit: boolean): string {
  const morphology = (result: string) =>
    `<feMorphology in="SourceAlpha" operator="dilate" radius="0" result="${result}"/>`;
  if (!webKit || scale <= 1) return morphology('expanded');
  // Combine the copies by their maximum, like a dilation. Merging their alpha
  // would add it up and darken the outline of dimmed words, so carry it in an
  // opaque color channel, where "lighten" takes the maximum.
  const grow = (axis: 'x' | 'y', from: string, result: string) =>
    `<feOffset in="${from}" d${axis}="0" data-forward="d${axis}" result="${axis}-after"/>` +
    `<feOffset in="${from}" d${axis}="-1" result="${axis}-start"/>` +
    `<feOffset in="${axis}-start" d${axis}="1" data-back="d${axis}" result="${axis}-before"/>` +
    `<feBlend mode="lighten" in="${from}" in2="${axis}-after" result="${axis}-mixed"/>` +
    `<feBlend mode="lighten" in="${axis}-mixed" in2="${axis}-before" result="${result}"/>`;
  // Start from the source when the whole part is zero, because a zero radius
  // produces nothing.
  return (
    morphology('dilated') +
    '<feColorMatrix in="dilated" data-base values="0 0 0 1 0  0 0 0 1 0  0 0 0 1 0  0 0 0 0 1" result="level"/>' +
    grow('x', 'level', 'wide') +
    grow('y', 'wide', 'tall') +
    '<feColorMatrix in="tall" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1 0 0 0 0" result="expanded"/>'
  );
}

/** Set the outline radius in CSS pixels. Returns whether it draws anything. */
export function setDilation(
  filter: SVGFilterElement,
  radius: number,
  scale: number,
  webKit: boolean,
): boolean {
  const morphology = filter.querySelector('feMorphology')!;
  if (!webKit) {
    morphology.setAttribute('radius', String(radius));
    return radius > 0;
  }
  const sharp = Math.max(1, scale);
  // A positive width should still draw at 1x when it rounds below one pixel.
  const pixels = radius > 0 ? Math.max(1, Math.round(radius * sharp)) : 0;
  const whole = Math.floor(pixels / sharp);
  const rest = pixels - whole * sharp;
  morphology.setAttribute('radius', String(whole));
  filter.querySelector('[data-base]')?.setAttribute('in', whole ? 'dilated' : 'SourceAlpha');
  // The small excess keeps a truncated product from losing a whole pixel.
  const forward = rest ? (rest + 0.01) / sharp : 0;
  const back = rest ? (sharp - rest + 0.01) / sharp : 1;
  for (const offset of filter.querySelectorAll<SVGElement>('[data-forward]'))
    offset.setAttribute(offset.dataset.forward!, String(forward));
  for (const offset of filter.querySelectorAll<SVGElement>('[data-back]'))
    offset.setAttribute(offset.dataset.back!, String(back));
  return pixels > 0;
}
