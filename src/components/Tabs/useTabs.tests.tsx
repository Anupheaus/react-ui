import React from 'react';
import { act, fireEvent, render, renderHook, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import { useTabs } from './useTabs';

class MockIntersectionObserver {
  observe() { return undefined; }
  unobserve() { return undefined; }
  disconnect() { return undefined; }
}

beforeAll(() => {
  Object.defineProperty(globalThis, 'IntersectionObserver', {
    writable: true,
    configurable: true,
    value: MockIntersectionObserver,
  });
});

describe('useTabs', () => {
  it('selectedTabIndex starts at 0', () => {
    const { result } = renderHook(() => {
      const hook = useTabs();
      return { ...hook, selectedTabIndex: hook.selectedTabIndex };
    });
    expect(result.current.selectedTabIndex).toBe(0);
  });

  it('selectTab(n) sets selectedTabIndex to n', () => {
    const { result } = renderHook(() => {
      const hook = useTabs();
      return { ...hook, selectedTabIndex: hook.selectedTabIndex };
    });
    act(() => { result.current.selectTab(2); });
    expect(result.current.selectedTabIndex).toBe(2);
  });

  it('selectTab(fn) receives current index and sets the returned value', () => {
    const { result } = renderHook(() => {
      const hook = useTabs();
      return { ...hook, selectedTabIndex: hook.selectedTabIndex };
    });
    act(() => { result.current.selectTab(3); });
    act(() => { result.current.selectTab(i => i + 1); });
    expect(result.current.selectedTabIndex).toBe(4);
  });

  it('Tabs is a non-null React component object', () => {
    const { result } = renderHook(() => useTabs());
    expect(result.current.Tabs).toBeDefined();
    expect(result.current.Tabs).not.toBeNull();
  });

  it('Tab is a non-null React component object', () => {
    const { result } = renderHook(() => useTabs());
    expect(result.current.Tab).toBeDefined();
    expect(result.current.Tab).not.toBeNull();
  });

  describe('tab content wrapper min-width', () => {
    // tab-content-inner defaults to min-width:0 so a child that manages its own horizontal overflow
    // (a Table with resizable columns, a horizontal board) can shrink to the tab width and let its
    // own scroller take the overflow, instead of forcing the whole tab — and its ancestors — wider.
    function SingleTab({ minWidth }: { minWidth?: number }) {
      const { Tabs, Tab } = useTabs();
      return (
        <Tabs>
          <Tab label="A" minWidth={minWidth}>Content A</Tab>
        </Tabs>
      );
    }

    it('tab-content-inner has min-width: 0 by default', async () => {
      const { container } = render(<SingleTab />);
      await waitFor(() => {
        const inner = container.querySelector('tab-content-inner') as HTMLElement | null;
        expect(inner).not.toBeNull();
        // jsdom serialises inline `min-width: 0` as the string '0'; parse so an unset value ('' → NaN) still fails.
        expect(parseFloat(inner!.style.minWidth)).toBe(0);
      });
    });

    it('a minWidth passed to Tab overrides the tab-content-inner default', async () => {
      const { container } = render(<SingleTab minWidth={200} />);
      await waitFor(() => {
        const inner = container.querySelector('tab-content-inner') as HTMLElement | null;
        expect(inner).not.toBeNull();
        expect(inner!.style.minWidth).toBe('200px');
      });
    });
  });

  describe('vertical orientation', () => {
    function VerticalTabs() {
      const { Tabs, Tab } = useTabs();
      return (
        <Tabs orientation="vertical">
          <Tab label="A">Content A</Tab>
          <Tab label="B">Content B</Tab>
        </Tabs>
      );
    }

    it('outer tabs element is horizontal (no is-vertical class) when orientation="vertical"', async () => {
      const { container } = render(<VerticalTabs />);
      await waitFor(() => {
        const tabsEl = container.querySelector('tabs');
        expect(tabsEl).not.toBeNull();
        expect(tabsEl!.className).not.toContain('is-vertical');
      });
    });

    it('tabs-buttons element has is-vertical class when orientation="vertical"', async () => {
      const { container } = render(<VerticalTabs />);
      await waitFor(() => {
        const buttonsEl = container.querySelector('tabs-buttons');
        expect(buttonsEl).not.toBeNull();
        expect(buttonsEl!.className).toContain('is-vertical');
      });
    });

    it('switching tabs in vertical mode applies slide-up to inactive tab content (not slide-left)', async () => {
      function VerticalTabsWithButton() {
        const { Tabs, Tab, selectTab } = useTabs();
        const goToB = React.useCallback(() => selectTab(1), [selectTab]);
        return (
          <div>
            <Tabs orientation="vertical">
              <Tab label="A">Content A</Tab>
              <Tab label="B">Content B</Tab>
            </Tabs>
            <button onClick={goToB}>Go to B</button>
          </div>
        );
      }
      const { container, getByText } = render(<VerticalTabsWithButton />);
      await waitFor(() => expect(container.querySelectorAll('tab').length).toBeGreaterThan(0));

      act(() => { fireEvent.click(getByText('Go to B')); });

      await waitFor(() => {
        const tabEls = container.querySelectorAll('tab');
        expect(tabEls[0].className).toContain('slide-up');
        expect(tabEls[0].className).not.toContain('slide-left');
        expect(tabEls[1].className).toContain('is-visible');
      });
    });

    it('switching tabs in horizontal mode still applies slide-left (no regression)', async () => {
      function HorizontalTabsWithButton() {
        const { Tabs, Tab, selectTab } = useTabs();
        const goToB = React.useCallback(() => selectTab(1), [selectTab]);
        return (
          <div>
            <Tabs>
              <Tab label="A">Content A</Tab>
              <Tab label="B">Content B</Tab>
            </Tabs>
            <button onClick={goToB}>Go to B</button>
          </div>
        );
      }
      const { container, getByText } = render(<HorizontalTabsWithButton />);
      await waitFor(() => expect(container.querySelectorAll('tab').length).toBeGreaterThan(0));

      act(() => { fireEvent.click(getByText('Go to B')); });

      await waitFor(() => {
        const tabEls = container.querySelectorAll('tab');
        expect(tabEls[0].className).toContain('slide-left');
        expect(tabEls[0].className).not.toContain('slide-up');
        expect(tabEls[1].className).toContain('is-visible');
      });
    });
  });
  // A tab of costly content (a table) can wait until it is first shown, so a window opening on another tab is not held up
  // rendering what nobody is looking at.
  describe('lazy tab', () => {
    function LazyTabs() {
      const { Tabs, Tab, selectTab } = useTabs();
      return (
        <div>
          <Tabs>
            <Tab label="A">Content A</Tab>
            <Tab label="B" lazy>Content B</Tab>
            <Tab label="C">Content C</Tab>
          </Tabs>
          <button onClick={() => selectTab(1)}>Go to B</button>
          <button onClick={() => selectTab(0)}>Go to A</button>
        </div>
      );
    }

    it('does not render its content until it is first shown', async () => {
      const { container, queryByText } = render(<LazyTabs />);
      await waitFor(() => expect(container.querySelectorAll('tabs-content tab').length).toBe(3));

      expect(queryByText('Content B')).toBeNull();
      // A tab that is not lazy still renders while hidden.
      expect(queryByText('Content C')).not.toBeNull();
    });

    it('renders its content once shown, and keeps it after another tab is shown', async () => {
      const { container, getByText, queryByText } = render(<LazyTabs />);
      await waitFor(() => expect(container.querySelectorAll('tabs-content tab').length).toBe(3));

      act(() => { fireEvent.click(getByText('Go to B')); });
      await waitFor(() => expect(queryByText('Content B')).not.toBeNull());

      act(() => { fireEvent.click(getByText('Go to A')); });
      await waitFor(() => expect(container.querySelectorAll('tabs-content tab')[0].className).toContain('is-visible'));
      expect(queryByText('Content B')).not.toBeNull();
    });
  });

  // Moving focus inside a tab (opening a drop-down, tabbing) made the browser scroll the clipped tab area sideways by the 50px the
  // neighbouring tab sits beside it, shifting the tab and showing the neighbour at its edge (sc-1935).
  describe('focus inside a tab', () => {
    function TwoTabs() {
      const { Tabs, Tab } = useTabs();
      return (
        <Tabs>
          <Tab label="A"><input aria-label="field" /></Tab>
          <Tab label="B">Content B</Tab>
        </Tabs>
      );
    }

    const tabsContentOf = async (container: HTMLElement) => {
      await waitFor(() => expect(container.querySelector('tabs-content tab')).not.toBeNull());
      return container.querySelector('tabs-content') as HTMLElement;
    };

    it('clips the tab area rather than leaving it scrollable, so focus cannot move it', async () => {
      const { container } = render(<TwoTabs />);
      const tabsContent = await tabsContentOf(container);

      expect(getComputedStyle(tabsContent).overflow).toBe('clip');
      expect(getComputedStyle(container.querySelector('tabs-content tab') as HTMLElement).overflow).toBe('clip');
    });

    it('puts the tab area straight back if a browser scrolls it sideways anyway', async () => {
      const { container } = render(<TwoTabs />);
      const tabsContent = await tabsContentOf(container);
      const scrollTo = vi.fn();
      Object.defineProperty(tabsContent, 'scrollTo', { configurable: true, value: scrollTo });
      Object.defineProperty(tabsContent, 'scrollLeft', { configurable: true, value: 50 });

      fireEvent.scroll(tabsContent);

      expect(scrollTo).toHaveBeenCalledWith(0, 0);
    });

    it('leaves the tab area alone when it has not moved', async () => {
      const { container } = render(<TwoTabs />);
      const tabsContent = await tabsContentOf(container);
      const scrollTo = vi.fn();
      Object.defineProperty(tabsContent, 'scrollTo', { configurable: true, value: scrollTo });

      fireEvent.focus(container.querySelector('input') as HTMLElement);
      fireEvent.scroll(tabsContent);

      expect(scrollTo).not.toHaveBeenCalled();
    });
  });

  describe('tab colours', () => {
    function ColouredTabs({ backgroundColor }: { backgroundColor: string }) {
      const { Tabs, Tab } = useTabs();
      return (
        <Tabs>
          <Tab label="Coloured" testId="coloured" backgroundColor={backgroundColor} textColor="rgb(1, 2, 3)">Content A</Tab>
          <Tab label="Plain" testId="plain">Content B</Tab>
        </Tabs>
      );
    }

    it('paints only the tab that was given colours, and follows a change of colour', async () => {
      const { getByTestId, rerender } = render(<ColouredTabs backgroundColor="rgb(10, 20, 30)" />);

      await waitFor(() => expect(getComputedStyle(getByTestId('coloured')).backgroundColor).toBe('rgb(10, 20, 30)'));
      expect(getComputedStyle(getByTestId('coloured')).color).toBe('rgb(1, 2, 3)');
      expect(getComputedStyle(getByTestId('plain')).backgroundColor).not.toBe('rgb(10, 20, 30)');

      rerender(<ColouredTabs backgroundColor="rgb(40, 50, 60)" />);
      await waitFor(() => expect(getComputedStyle(getByTestId('coloured')).backgroundColor).toBe('rgb(40, 50, 60)'));
    });
  });
});
