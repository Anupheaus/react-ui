import { render, screen } from '@testing-library/react';
import { useContext } from 'react';
import { ThemeProvider } from './ThemeProvider';
import { ThemeContext } from './ThemeContext';
import { DefaultTheme } from './themes';
import type { Theme } from './themes';

function ContextReader() {
  const { theme, isValid, device } = useContext(ThemeContext);
  return <div data-testid="context" data-valid={String(isValid)} data-device={device} data-text-colour={theme.text.color} />;
}

function allStyleText(): string {
  return Array.from(document.querySelectorAll('style')).map(style => style.textContent).join('\n');
}

describe('ThemeProvider', () => {
  it('provides the theme to its children as a valid context', () => {
    const theme: Theme = Object.merge({}, DefaultTheme, { text: { color: 'rgb(1, 2, 3)' } });
    render(<ThemeProvider theme={theme}><ContextReader /></ThemeProvider>);

    const context = screen.getByTestId('context');
    expect(context).toHaveAttribute('data-valid', 'true');
    expect(context).toHaveAttribute('data-device', 'web');
    expect(context).toHaveAttribute('data-text-colour', 'rgb(1, 2, 3)');
  });

  it('applies the theme text settings to the page', () => {
    const theme: Theme = Object.merge({}, DefaultTheme, { text: { family: 'ThemeTestFamily' } });
    render(<ThemeProvider theme={theme}><span /></ThemeProvider>);
    expect(allStyleText()).toContain('ThemeTestFamily');
  });

  it('declares a font face for each theme font', () => {
    const theme: Theme = {
      ...DefaultTheme,
      fonts: [
        { fontFamily: 'BrandSans', src: 'url(/brand-sans.woff2)', fontWeight: 700, fontStyle: 'italic' },
        { fontFamily: 'BrandSerif', src: 'url(/brand-serif.woff2)' },
      ],
    };
    render(<ThemeProvider theme={theme}><span /></ThemeProvider>);

    const styleText = allStyleText();
    expect(styleText).toMatch(/@font-face\{font-family:BrandSans;src:url\(\/brand-sans.woff2\);font-weight:700;font-style:italic;\}/);
    expect(styleText).toMatch(/@font-face\{font-family:BrandSerif;src:url\(\/brand-serif.woff2\);\}/);
  });

  it('adds the given global styles', () => {
    render(<ThemeProvider theme={DefaultTheme} globalStyles={{ '.theme-test-global': { color: 'rgb(9, 8, 7)' } }}><span /></ThemeProvider>);
    expect(allStyleText()).toContain('.theme-test-global{color:rgb(9, 8, 7);}');
  });
});
