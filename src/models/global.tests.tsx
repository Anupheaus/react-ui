import { render } from '@testing-library/react';
import type { MouseEvent } from 'react';
import { ReactListItem } from './global';

interface Fruit {
  colour: string;
}

function renderListItem(item: Parameters<typeof ReactListItem.render>[0]) {
  return render(<>{ReactListItem.render(item)}</>);
}

describe('ReactListItem.render', () => {
  it('renders the label when there is one', () => {
    const { container } = renderListItem({ id: 'apple', text: 'Apple', label: <strong>Crisp apple</strong> });
    expect(container.querySelector('strong')).toHaveTextContent('Crisp apple');
  });

  it('renders the text when there is no label', () => {
    const { container } = renderListItem({ id: 'apple', text: 'Apple' });
    expect(container).toHaveTextContent('Apple');
    expect(container.querySelector('skeleton')).toBeNull();
  });

  it('renders a visible text skeleton for an item that is still loading', () => {
    const { container } = renderListItem(new Promise<ReactListItem>(() => void 0));
    expect(container.querySelector('skeleton')).toHaveClass('is-visible');
  });

  it('renders a skeleton for a missing item or one without text', () => {
    expect(renderListItem(undefined).container.querySelector('skeleton')).not.toBeNull();
    expect(renderListItem({ id: 'blank', text: '' }).container.querySelector('skeleton')).not.toBeNull();
  });
});

describe('ReactListItem.from', () => {
  it('makes a list item from a string, using it as the id and text', () => {
    expect(ReactListItem.from('apple')).toEqual({ id: 'apple', text: 'apple' });
  });

  it('returns a list item as it is, keeping its text and label', () => {
    const item: ReactListItem = { id: 'apple', text: 'Apple', label: <strong>Crisp apple</strong>, iconName: 'add' };
    expect(ReactListItem.from(item)).toBe(item);
  });

  it('uses the id as the text for a record that has no text', () => {
    const record = { id: 'apple' } as ReactListItem;
    expect(ReactListItem.from(record)).toEqual({ id: 'apple', text: 'apple' });
  });
});

describe('ReactListItem.is', () => {
  it('accepts a plain object with an id and text', () => {
    expect(ReactListItem.is({ id: 'apple', text: 'Apple' })).toBe(true);
  });

  it('rejects anything without an id or text', () => {
    expect(ReactListItem.is({ id: '', text: 'Apple' })).toBe(false);
    expect(ReactListItem.is({ id: 'apple' })).toBe(false);
    expect(ReactListItem.is('apple')).toBe(false);
    expect(ReactListItem.is(null)).toBe(false);
  });
});

describe('ReactListItem.createClickEvent', () => {
  const item: ReactListItem<Fruit> = { id: 'apple', text: 'Apple', ordinal: 4, data: { colour: 'red' } };

  it('adds the item details to the mouse event', () => {
    const mouseEvent = { type: 'click' } as MouseEvent;
    const event = ReactListItem.createClickEvent(mouseEvent, item);

    expect(event).toBe(mouseEvent);
    expect(event.id).toBe('apple');
    expect(event.item).toBe(item);
    expect(event.data).toEqual({ colour: 'red' });
    expect(event.ordinal).toBe(4);
  });

  it('uses the given index as the ordinal when there is one', () => {
    const event = ReactListItem.createClickEvent({ type: 'click' } as MouseEvent, item, 1);
    expect(event.ordinal).toBe(1);
  });
});

describe('ReactListItem.createEvent', () => {
  const item: ReactListItem<Fruit> = { id: 'pear', text: 'Pear', ordinal: 2, data: { colour: 'green' } };

  it('creates a synthetic event carrying the item details', () => {
    const event = ReactListItem.createEvent(item);

    expect(event.id).toBe('pear');
    expect(event.item).toBe(item);
    expect(event.data).toEqual({ colour: 'green' });
    expect(event.ordinal).toBe(2);
    expect(event.type).toBe('ListItemEvent');
    expect(event.nativeEvent).toBeInstanceOf(Event);
    expect(typeof event.timeStamp).toBe('number');
    expect(() => event.persist()).not.toThrow();
  });

  it('tracks preventDefault and stopPropagation', () => {
    const event = ReactListItem.createEvent(item);
    expect(event.isDefaultPrevented()).toBe(false);
    expect(event.isPropagationStopped()).toBe(false);

    event.preventDefault();
    event.stopPropagation();

    expect(event.isDefaultPrevented()).toBe(true);
    expect(event.isPropagationStopped()).toBe(true);
  });
});
