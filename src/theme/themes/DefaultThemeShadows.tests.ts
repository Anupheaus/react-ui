import { DefaultTheme } from './DefaultTheme';

const SHADOW_NAMES = ['veryLight', 'light', 'medium', 'heavy', 'veryHeavy', 'scroll'] as const;

describe('DefaultTheme shadows', () => {
  it.each(SHADOW_NAMES)('%s gives an outer shadow by default', shadowName => {
    const shadow = DefaultTheme.shadows[shadowName](false);
    expect(typeof shadow).toBe('string');
    expect(shadow).not.toContain('inset');
  });

  it.each(SHADOW_NAMES)('%s insets every layer of the shadow when asked', shadowName => {
    const shadow = String(DefaultTheme.shadows[shadowName](true));
    const layers = shadow.split(/,(?![^(]*\))/);
    expect(layers.every(layer => layer.trim().startsWith('inset '))).toBe(true);
    expect(shadow.replace(/inset /g, '')).toBe(DefaultTheme.shadows[shadowName](false));
  });
});
