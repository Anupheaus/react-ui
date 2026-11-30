import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { useContext } from 'react';
import { DateTime, Settings } from 'luxon';
import { LocaleProvider } from './LocaleProvider';
import { LocaleContext } from './LocaleContext';
import type { LocaleSettings } from './LocaleModels';
import { useLocale } from './useLocale';

const ukSettings: LocaleSettings = { locale: 'en-GB', currency: 'GBP' };
const ISO_DATE = '2026-09-28T09:30:00Z';

function createWrapper(settings: LocaleSettings, onChange?: (settings: LocaleSettings) => void) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return <LocaleProvider settings={settings} onChange={onChange}>{children}</LocaleProvider>;
  };
}

function utcDate(): DateTime {
  return DateTime.fromISO(ISO_DATE, { zone: 'utc' });
}

let originalLocale: string;
let originalZone: typeof Settings.defaultZone;

beforeEach(() => {
  originalLocale = Settings.defaultLocale;
  originalZone = Settings.defaultZone;
  Settings.defaultZone = 'utc';
});

afterEach(() => {
  Settings.defaultLocale = originalLocale;
  Settings.defaultZone = originalZone;
});

describe('LocaleProvider', () => {
  it('sets the default Luxon locale from its settings', () => {
    renderHook(() => useLocale(), { wrapper: createWrapper({ locale: 'fr-FR', currency: 'EUR' }) });
    expect(Settings.defaultLocale).toBe('fr-FR');
  });

  it('provides the settings and an onChange that updates the Luxon locale and calls back', () => {
    const onChange = vi.fn();
    const { result } = renderHook(() => useContext(LocaleContext), { wrapper: createWrapper(ukSettings, onChange) });
    expect(result.current.settings).toBe(ukSettings);

    const germanSettings: LocaleSettings = { locale: 'de-DE', currency: 'EUR' };
    act(() => { result.current.onChange?.(germanSettings); });

    expect(Settings.defaultLocale).toBe('de-DE');
    expect(onChange).toHaveBeenCalledWith(germanSettings);
  });

  it('still updates the Luxon locale when no onChange is given', () => {
    const { result } = renderHook(() => useContext(LocaleContext), { wrapper: createWrapper(ukSettings) });

    act(() => { result.current.onChange?.({ locale: 'es-ES', currency: 'EUR' }); });

    expect(Settings.defaultLocale).toBe('es-ES');
  });
});

describe('useLocale — toDate and isValidISODate', () => {
  it('returns a DateTime unchanged', () => {
    const { result } = renderHook(() => useLocale(), { wrapper: createWrapper(ukSettings) });
    const date = utcDate();
    expect(result.current.toDate(date)).toBe(date);
  });

  it('treats an invalid DateTime as not a valid ISO date', () => {
    const { result } = renderHook(() => useLocale(), { wrapper: createWrapper(ukSettings) });
    expect(result.current.isValidISODate(DateTime.invalid('broken'))).toBe(false);
  });

  it('treats a value of another type as not a valid ISO date', () => {
    const { result } = renderHook(() => useLocale(), { wrapper: createWrapper(ukSettings) });
    expect(result.current.isValidISODate(42 as unknown as string)).toBe(false);
  });
});

describe('useLocale — formatDate styles without custom formats', () => {
  it('formats a long date', () => {
    const { result } = renderHook(() => useLocale(), { wrapper: createWrapper(ukSettings) });
    expect(result.current.formatDate(utcDate(), { type: 'long', mode: 'date' })).toBe('28 September 2026');
  });

  it('formats a readable date with the day, month name and year', () => {
    const { result } = renderHook(() => useLocale(), { wrapper: createWrapper(ukSettings) });
    expect(result.current.formatDate(utcDate(), { type: 'readable', mode: 'date' })).toBe('28 September 2026');
  });

  it('formats a short time on the 24-hour clock', () => {
    const { result } = renderHook(() => useLocale(), { wrapper: createWrapper(ukSettings) });
    expect(result.current.formatDate(utcDate(), { type: 'short', mode: 'time' })).toBe('09:30');
  });

  it('formats a long time with seconds and the zone', () => {
    const { result } = renderHook(() => useLocale(), { wrapper: createWrapper(ukSettings) });
    expect(result.current.formatDate(utcDate(), { type: 'long', mode: 'time' })).toBe('09:30:00 UTC');
  });

  it('formats a readable time on the 12-hour clock', () => {
    const { result } = renderHook(() => useLocale(), { wrapper: createWrapper(ukSettings) });
    expect(result.current.formatDate(utcDate(), { type: 'readable', mode: 'time' })).toMatch(/^09:30\s?am$/i);
  });

  it('uses the time format from the settings for a time', () => {
    const { result } = renderHook(() => useLocale(), { wrapper: createWrapper({ ...ukSettings, timeFormat: 'HH.mm' }) });
    expect(result.current.formatDate(utcDate(), { mode: 'time', type: 'readable' })).toBe('09.30');
  });

  it('falls back to the locale default when no type, mode or format applies', () => {
    const { result } = renderHook(() => useLocale(), { wrapper: createWrapper(ukSettings) });
    expect(result.current.formatDate(utcDate(), { type: 'readable' })).toBe('28/09/2026');
  });
});
