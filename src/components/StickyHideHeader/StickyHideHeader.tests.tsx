import { render } from '@testing-library/react';
import { StickyHideHeader } from './StickyHideHeader';
import type { ScrollContextValue } from '../Scroller/ScrollContext';
import { ScrollContext } from '../Scroller/ScrollContext';

// The header slides up 1:1 with the first scroll down (until it and its shadow are gone), stays hidden while scrolling
// further down, slides back in by however far the user scrolls up from anywhere, and is fully shown again at the top.

const HEADER_HEIGHT = 40;
const SHADOW_HEIGHT = 10;
const MAX_TRANSLATE = HEADER_HEIGHT + SHADOW_HEIGHT;

function scrollAt(scrollTop: number): ScrollContextValue {
  return { scrollTop, scrollLeft: 0, scrollRight: 0, scrollBottom: 0 };
}

interface HarnessProps {
  scrollTop: number;
  onHeightChange?(height: number): void;
}

function Harness({ scrollTop, onHeightChange }: HarnessProps) {
  return (
    <ScrollContext.Provider value={scrollAt(scrollTop)}>
      <StickyHideHeader className="header" contentClassName="header-content" onHeightChange={onHeightChange}>
        <button>Add</button>
      </StickyHideHeader>
    </ScrollContext.Provider>
  );
}

function getTranslateY(container: HTMLElement): string {
  return (container.querySelector('sticky-hide-header') as HTMLElement).style.transform;
}

describe('StickyHideHeader', () => {
  beforeEach(() => {
    // jsdom has no layout: the header content reports the height a browser would measure.
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (this: HTMLElement) {
      return this.tagName.toLowerCase() === 'sticky-hide-header-content' ? HEADER_HEIGHT : 0;
    });
  });

  afterEach(() => { vi.restoreAllMocks(); });

  it('throws when rendered outside a Scroller or ScrollContextProvider', () => {
    vi.spyOn(console, 'error').mockImplementation(() => void 0);
    expect(() => render(<StickyHideHeader>header</StickyHideHeader>)).toThrow('useScroller must be used within a Scroller or ScrollContextProvider');
  });

  it('renders its children and reports its measured height', () => {
    const onHeightChange = vi.fn();
    const { container, getByRole } = render(<Harness scrollTop={0} onHeightChange={onHeightChange} />);

    expect(getByRole('button', { name: 'Add' })).toBeInTheDocument();
    expect(container.querySelector('sticky-hide-header')).toHaveClass('header');
    expect(container.querySelector('sticky-hide-header-content')).toHaveClass('header-content');
    expect(onHeightChange).toHaveBeenLastCalledWith(HEADER_HEIGHT);
  });

  it('reserves its height plus the shadow without pushing the content down', () => {
    const { container } = render(<Harness scrollTop={0} />);
    const header = container.querySelector('sticky-hide-header') as HTMLElement;
    expect(header.style.height).toBe(`${MAX_TRANSLATE}px`);
    expect(header.style.marginBottom).toBe(`-${MAX_TRANSLATE}px`);
    expect(header.style.transform).toBe('translateY(0px)');
  });

  it('slides up with the first scroll down, then back in as the user scrolls up', () => {
    const { container, rerender } = render(<Harness scrollTop={0} />);

    rerender(<Harness scrollTop={20} />);
    expect(getTranslateY(container)).toBe('translateY(-20px)');

    rerender(<Harness scrollTop={200} />);
    expect(getTranslateY(container)).toBe(`translateY(-${MAX_TRANSLATE}px)`);

    rerender(<Harness scrollTop={300} />);
    expect(getTranslateY(container)).toBe(`translateY(-${MAX_TRANSLATE}px)`);

    // Scrolling up 20px from far down reveals 20px of the header.
    rerender(<Harness scrollTop={280} />);
    expect(getTranslateY(container)).toBe(`translateY(-${MAX_TRANSLATE - 20}px)`);

    // Scrolling down again hides it by the same amount.
    rerender(<Harness scrollTop={290} />);
    expect(getTranslateY(container)).toBe(`translateY(-${MAX_TRANSLATE - 10}px)`);

    // Scrolling up past the header's height reveals it fully, even before reaching the top.
    rerender(<Harness scrollTop={30} />);
    expect(getTranslateY(container)).toBe('translateY(0px)');

    rerender(<Harness scrollTop={0} />);
    expect(getTranslateY(container)).toBe('translateY(0px)');

    // Back at the top, the next scroll down slides it 1:1 again.
    rerender(<Harness scrollTop={15} />);
    expect(getTranslateY(container)).toBe('translateY(-15px)');
  });
});
