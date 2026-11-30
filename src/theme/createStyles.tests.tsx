import { render, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { createStyles } from './createStyles';
import { ThemeProvider } from './ThemeProvider';
import { useTheme } from './useTheme';
import { DefaultTheme } from './themes';
import type { Theme } from './themes';

function themeWrapper(theme: Theme) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return <ThemeProvider theme={theme}>{children}</ThemeProvider>;
  };
}

const customTheme: Theme = Object.merge({}, DefaultTheme, { gaps: { fields: 99 }, transitions: { duration: 250 } });

describe('createStyles', () => {
  it('turns each style into a class name and applies its CSS', () => {
    const useStyles = createStyles({ box: { color: 'rgb(255, 0, 0)' } });
    function Box() {
      const { css } = useStyles();
      return <div data-testid="box" className={css.box} />;
    }
    const { getByTestId } = render(<Box />);

    const box = getByTestId('box');
    expect(box.className).toMatch(/react-ui/);
    expect(getComputedStyle(box).color).toBe('rgb(255, 0, 0)');
  });

  it('uses the given prefix for the class names', () => {
    const { result } = renderHook(() => createStyles({ box: { color: 'red' } }, { prefix: 'custom-prefix' })());
    expect(result.current.css.box).toMatch(/custom-prefix/);
  });

  it('replaces $name references with the generated class name of that style', () => {
    const useStyles = createStyles({
      child: { color: 'rgb(0, 0, 255)' },
      parent: { '&:hover .$child': { color: 'rgb(0, 255, 0)' } },
    });
    const { result } = renderHook(() => useStyles());
    const { css } = result.current;
    const styleText = Array.from(document.querySelectorAll('style')).map(style => style.textContent).join('\n');

    // the child carries more than one class; the reference must resolve to one of them
    const referencedChildClass = css.child.split(' ').find(className => styleText.includes(`:hover .${className}{`));
    expect(referencedChildClass).toBeDefined();
    expect(styleText).not.toContain('$child');
  });

  it('uses the default theme outside a ThemeProvider and the provided theme inside one', () => {
    const useStyles = createStyles(theme => ({ box: { marginTop: theme.gaps.fields } }));
    const { result: outside } = renderHook(() => useStyles());
    const { result: inside } = renderHook(() => useStyles(), { wrapper: themeWrapper(customTheme) });

    expect(outside.current.theme).toBe(DefaultTheme);
    expect(inside.current.theme).toBe(customTheme);
    expect(inside.current.device).toBe('web');
  });

  it('join() combines class names and skips blank ones', () => {
    const { result } = renderHook(() => createStyles({})());
    expect(result.current.join('first', undefined, false, '', 'second')).toBe('first second');
    expect(result.current.join(undefined, '')).toBeUndefined();
  });

  it('toPx() converts numbers to pixels and keeps pixel strings', () => {
    const { result } = renderHook(() => createStyles({})());
    const { toPx } = result.current;
    expect(toPx(12)).toBe('12px');
    expect(toPx('8px')).toBe('8px');
    expect(toPx(undefined)).toBeUndefined();
    expect(toPx('50%')).toBeUndefined();
  });

  it('alterTheme() merges the alterations into the current theme', () => {
    const { result } = renderHook(() => {
      const { alterTheme } = createStyles({})();
      return alterTheme(theme => ({ tooltip: { backgroundColor: 'purple', textColor: theme.text.color } }));
    });
    expect(result.current.tooltip.backgroundColor).toBe('purple');
    expect(result.current.tooltip.textColor).toBe(DefaultTheme.text.color);
    expect(result.current.text).toEqual(DefaultTheme.text);
  });

  it('useInlineStyle() returns the styles, or undefined when there are none', () => {
    const { result } = renderHook(() => {
      const { useInlineStyle } = createStyles({})();
      return {
        withStyles: useInlineStyle(() => ({ width: 10 })),
        withoutStyles: useInlineStyle(() => ({}), []),
      };
    });
    expect(result.current.withStyles).toEqual({ width: 10 });
    expect(result.current.withoutStyles).toBeUndefined();
  });
});

describe('createStyles — theme tools', () => {
  function renderTools() {
    const { result } = renderHook(() => createStyles({})(), { wrapper: themeWrapper(customTheme) });
    return result.current.tools;
  }

  it('gap() resolves named gaps from the theme, passes numbers through and falls back to the default', () => {
    const { gap } = renderTools();
    expect(gap('fields', 4)).toBe(99);
    expect(gap(7, 4)).toBe(7);
    expect(gap(undefined, 4)).toBe(4);
    expect(gap('unknown' as 'fields', 4)).toBe(4);
  });

  it('applyTransition() uses the theme transition settings', () => {
    expect(renderTools().applyTransition('opacity')).toEqual({
      transitionProperty: 'opacity',
      transitionDuration: '250ms',
      transitionTimingFunction: customTheme.transitions.function,
    });
  });

  it('toPx() converts values and falls back to the default', () => {
    const { toPx } = renderTools();
    expect(toPx(5, '0px')).toBe('5px');
    expect(toPx('6px', '0px')).toBe('6px');
    expect(toPx('50%', '0px')).toBe('50%');
    expect(toPx(undefined, '1px')).toBe('1px');
  });

  it('valueOf().using().andProperty() finds the first defined value among the keys', () => {
    const { valueOf } = renderTools();
    const states = { active: { color: undefined }, normal: { color: 'blue', size: 3 } } as { active: { color?: string; size?: number }; normal: { color?: string; size?: number } };

    expect(valueOf(states).using('active', 'normal').andProperty('color')).toBe('blue');
    expect(valueOf(states).using('active').andProperty('size', 8)).toBe(8);
    expect(valueOf(states).using('active').andProperty('color')).toBeUndefined();
    expect(valueOf(undefined as typeof states | undefined).using('normal').andProperty('color')).toBeUndefined();
  });

  it('makeImportant() marks a value important', () => {
    const { makeImportant } = renderTools();
    expect(makeImportant('red')).toBe('red !important');
    expect(makeImportant(undefined)).toBeUndefined();
  });

  it('modifyColor() gives a Color that can be adjusted', () => {
    expect(renderTools().modifyColor('#000000').lighten(1).hex()).toBe('#000000');
    expect(renderTools().modifyColor('#ff0000').alpha(0.5).string()).toBe('rgba(255, 0, 0, 0.5)');
  });
});

describe('useTheme', () => {
  it('gives the theme context', () => {
    const { result: outside } = renderHook(() => useTheme());
    const { result: inside } = renderHook(() => useTheme(), { wrapper: themeWrapper(customTheme) });

    expect(outside.current.isValid).toBe(false);
    expect(inside.current).toEqual({ theme: customTheme, isValid: true, device: 'web' });
  });
});
