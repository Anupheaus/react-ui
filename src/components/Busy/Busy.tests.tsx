import { render } from '@testing-library/react';
import { DefaultTheme, ThemeProvider } from '../../theme';
import type { Theme } from '../../theme';
import { Busy } from './Busy';

// Busy shows a linear bar by default, a spinner or a pulsing dot when asked, sized by name or in pixels, coloured by the
// theme's busy colour when it has one. The spinner and dot show their children (e.g. a message) beside them.

const BUSY_COLOUR = 'rgb(255, 0, 0)';
const THEME_WITH_BUSY_COLOUR: Theme = { ...DefaultTheme, busy: { color: BUSY_COLOUR } };

function getDot(container: HTMLElement): HTMLElement {
  return container.querySelector('busy > span') as HTMLElement;
}

describe('Busy', () => {
  it('shows a linear progress bar by default', () => {
    const { container } = render(<Busy className="loading" />);
    expect(container.querySelector('busy')).toHaveClass('loading');
    expect(container.querySelector('.MuiLinearProgress-root')).not.toBeNull();
    expect(container.querySelector('.MuiCircularProgress-root')).toBeNull();
  });

  it.each([
    { size: 'small' as const, pixels: 12 },
    { size: 'normal' as const, pixels: 24 },
    { size: 'large' as const, pixels: 36 },
    { size: 50, pixels: 50 },
  ])('shows a $pixels px spinner with its children for size $size', ({ size, pixels }) => {
    const { container, getByText } = render(<Busy variant="circular" size={size}>Saving…</Busy>);
    const spinner = container.querySelector('.MuiCircularProgress-root') as HTMLElement;
    expect(spinner.style.width).toBe(`${pixels}px`);
    expect(spinner.style.height).toBe(`${pixels}px`);
    expect(getByText('Saving…')).toBeInTheDocument();
  });

  it.each([
    { size: 'small' as const, pixels: 7 },
    { size: 'normal' as const, pixels: 12 },
    { size: 'large' as const, pixels: 18 },
    { size: 50, pixels: 30 },
  ])('shows a $pixels px dot for size $size', ({ size, pixels }) => {
    const { container, getByText } = render(<Busy variant="dot" size={size}>Checking</Busy>);
    const dot = getDot(container);
    expect(dot.style.width).toBe(`${pixels}px`);
    expect(dot.style.height).toBe(`${pixels}px`);
    expect(getByText('Checking')).toBeInTheDocument();
    expect(container.querySelector('.MuiLinearProgress-root')).toBeNull();
  });

  it('colours the indicator with the theme\'s busy colour', () => {
    const { container } = render(
      <ThemeProvider theme={THEME_WITH_BUSY_COLOUR}>
        <Busy variant="dot" />
      </ThemeProvider>,
    );
    expect(getDot(container).style.backgroundColor).toBe(BUSY_COLOUR);
  });

  it('falls back to the primary colour when the theme has no busy colour', () => {
    const { container } = render(<Busy variant="dot" />);
    expect(getDot(container).style.backgroundColor).not.toBe('');
    expect(getDot(container).style.backgroundColor).not.toBe(BUSY_COLOUR);
  });
});
