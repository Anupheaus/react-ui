import { render, screen, waitFor } from '@testing-library/react';
import { useContext } from 'react';
import type { TabsContextProps } from './TabsContext';
import { TabsContext } from './TabsContext';
import { useTabs } from './useTabs';

// Each Tab registers itself with its Tabs through TabsContext, and re-registers (replacing its entry) when its props
// change. Outside Tabs the context is marked invalid and registering does nothing.

class MockIntersectionObserver {
  observe() { return undefined; }
  unobserve() { return undefined; }
  disconnect() { return undefined; }
}

beforeAll(() => {
  Object.defineProperty(globalThis, 'IntersectionObserver', { writable: true, configurable: true, value: MockIntersectionObserver });
});

describe('TabsContext', () => {
  it('is marked invalid with no-op tab registration outside Tabs', () => {
    let context: TabsContextProps | undefined;
    function Consumer() {
      context = useContext(TabsContext);
      return null;
    }
    render(<Consumer />);

    expect(context?.isValid).toBe(false);
    expect(context?.upsertTab({ id: 'tab', label: 'Tab', children: null })).toBeUndefined();
    expect(context?.removeTab('tab')).toBeUndefined();
  });

  it('replaces a tab\'s entry, in place, when the tab changes', async () => {
    interface TwoTabsProps {
      firstLabel: string;
    }
    function TwoTabs({ firstLabel }: TwoTabsProps) {
      const { Tabs, Tab } = useTabs();
      return (
        <Tabs>
          <Tab label={firstLabel}>First content</Tab>
          <Tab label="Second">Second content</Tab>
        </Tabs>
      );
    }
    const labels = () => Array.from(document.querySelectorAll('tabs-buttons button')).map(tabButton => tabButton.textContent);

    const { rerender } = render(<TwoTabs firstLabel="First" />);
    await waitFor(() => expect(labels()).toEqual(['First', 'Second']));

    rerender(<TwoTabs firstLabel="Renamed" />);
    await waitFor(() => expect(labels()).toEqual(['Renamed', 'Second']));
    expect(screen.getAllByText('Renamed')).toHaveLength(1);
  });
});
