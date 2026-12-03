/**
 * Whether a computed CSS colour (`rgb()` / `rgba()`, as `getComputedStyle` reports it) is light enough to need a darker
 * background behind it. Any other format counts as dark.
 */
export function isLightColor(color: string): boolean {
  const channels = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/.exec(color);
  if (channels == null) return false;
  const [red, green, blue] = channels.slice(1).map(channel => {
    const value = Number(channel) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  // WCAG relative luminance
  return (0.2126 * red) + (0.7152 * green) + (0.0722 * blue) > 0.4;
}
