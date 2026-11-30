import { vi } from 'vitest';
import { captureMouseClickEvents } from './captureMouseClickEvents';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('captureMouseClickEvents', () => {
  it('removes every listener it adds to the document body when detached', () => {
    const addSpy = vi.spyOn(document.body, 'addEventListener');
    const removeSpy = vi.spyOn(document.body, 'removeEventListener');
    const detachEvents = new Set<() => void>();
    const element = document.createElement('div');

    captureMouseClickEvents(detachEvents, element, {});
    detachEvents.forEach(detach => detach());

    const addedListeners = addSpy.mock.calls.map(([type, listener]) => [type, listener]);
    const removedListeners = removeSpy.mock.calls.map(([type, listener]) => [type, listener]);
    expect(addedListeners.map(([type]) => type)).toEqual(expect.arrayContaining(['mouseup', 'mousedown']));
    expect(removedListeners).toEqual(expect.arrayContaining(addedListeners));
    expect(removedListeners).toHaveLength(addedListeners.length);
  });
});
