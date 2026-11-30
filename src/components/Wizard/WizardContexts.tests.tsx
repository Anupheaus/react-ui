import { useContext } from 'react';
import { describe, it, expect } from 'vitest';
import { renderHook } from '@testing-library/react';
import { WizardContext, WizardEnabledContext, WizardRegistrationContext, WizardRenderModeContext, WizardStepIdContext } from './WizardContexts';

describe('WizardContexts defaults', () => {
  it('WizardContext defaults to an empty, inert wizard', () => {
    const { result } = renderHook(() => useContext(WizardContext));
    const { steps, moveNext, moveBack, navigateTo, setNextIsEnabled, setBackIsEnabled, registerStepValidator, checkStepIsValid } = result.current;

    expect(steps).toEqual([]);
    expect(moveNext()).toBeUndefined();
    expect(moveBack()).toBeUndefined();
    expect(navigateTo('any')).toBeUndefined();
    expect(setNextIsEnabled(false)).toBeUndefined();
    expect(setBackIsEnabled(false)).toBeUndefined();
    const unregister = registerStepValidator('step', () => true, () => void 0);
    expect(unregister()).toBeUndefined();
    expect(checkStepIsValid('step')).toBe(true);
  });

  it('WizardEnabledContext defaults to both directions enabled', () => {
    const { result } = renderHook(() => useContext(WizardEnabledContext));
    expect(result.current).toEqual({ isNextEnabled: true, isBackEnabled: true });
  });

  it('WizardRegistrationContext defaults to an invalid registration with no-op handlers', () => {
    const { result } = renderHook(() => useContext(WizardRegistrationContext));
    const { isValid, upsertStep, removeStep } = result.current;
    expect(isValid).toBe(false);
    expect(upsertStep({ id: 'step', children: null })).toBeUndefined();
    expect(removeStep('step')).toBeUndefined();
  });

  it('WizardStepIdContext and WizardRenderModeContext have sensible defaults', () => {
    expect(renderHook(() => useContext(WizardStepIdContext)).result.current).toEqual({ id: '' });
    expect(renderHook(() => useContext(WizardRenderModeContext)).result.current).toEqual({ mode: 'dialog' });
  });
});
