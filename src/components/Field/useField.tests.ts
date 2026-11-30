import { act, renderHook } from '@testing-library/react';
import { useField } from './useField';

interface Address {
  city?: string;
  postcode?: string;
}

const getCity = (address: Address) => address.city;
const setCity = (city: string | undefined) => ({ city });

describe('useField', () => {
  it('returns the value under the given name with a matching setter', () => {
    const { result } = renderHook(() => useField('city', { city: 'Leeds' } as Address, vi.fn(), getCity, setCity));
    expect(result.current.city).toBe('Leeds');
    expect(typeof result.current.setCity).toBe('function');
  });

  it('merges the setter changes into the source and reports the result', () => {
    const onChange = vi.fn();
    const source: Address = { city: 'Leeds', postcode: 'LS1' };
    const { result } = renderHook(() => useField('city', source, onChange, getCity, setCity));
    act(() => { result.current.setCity('York'); });
    expect(onChange).toHaveBeenCalledWith({ city: 'York', postcode: 'LS1' });
    // The source itself is left untouched
    expect(source.city).toBe('Leeds');
  });

  it('falls back to the default value when reading and when setting nothing', () => {
    const onChange = vi.fn();
    const defaultCity = () => 'Unknown';
    const { result } = renderHook(() => useField('city', {} as Address, onChange, getCity, setCity, defaultCity));
    expect(result.current.city).toBe('Unknown');
    act(() => { result.current.setCity(undefined as unknown as string); });
    expect(onChange).toHaveBeenCalledWith({ city: 'Unknown' });
  });
});
