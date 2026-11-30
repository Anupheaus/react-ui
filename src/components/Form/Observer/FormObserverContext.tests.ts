import { renderHook } from '@testing-library/react';
import { useContext } from 'react';
import { FormObserverContext } from './FormObserverContext';

describe('FormObserverContext — default value', () => {
  it('is not real, never reports dirty and ignores dirty updates outside an observer', () => {
    const { result } = renderHook(() => useContext(FormObserverContext));
    const { isReal, setIsDirty, getIsDirty } = result.current;
    expect(isReal).toBe(false);
    expect(setIsDirty('form-1', true)).toBeUndefined();
    expect(getIsDirty()).toBe(false);
  });
});
