import { describe, it, expect } from 'vitest';
import { createWizard } from './createWizard';
import type { WizardDefinition } from './WizardModels';

interface GreekLetters {
  alpha: string;
  beta: string;
}

describe('createWizard', () => {
  it('derives argsLength from the inner arrow function parameters', () => {
    const wizard = createWizard('ArgsLengthTwoWizard', () => (first: string, second: number) => <div>{first}{second}</div>);
    expect(wizard.argsLength).toBe(2);
  });

  it('reports zero args when the inner function has no parameters', () => {
    const wizard = createWizard('ArgsLengthZeroWizard', () => () => null);
    expect(wizard.argsLength).toBe(0);
  });

  it('counts destructured parameters as a single argument each', () => {
    const wizard = createWizard('ArgsLengthDestructuredWizard', () => ({ alpha, beta }: GreekLetters, [gamma]: string[]) => <div>{alpha}{beta}{gamma}</div>);
    expect(wizard.argsLength).toBe(2);
  });

  it('supports block-bodied function definitions', () => {
    const definition = function definitionFactory() {
      return function inner(single: string) { return <div>{single}</div>; };
    } as WizardDefinition<[string]>;
    const wizard = createWizard('ArgsLengthBlockWizard', definition);
    expect(wizard.argsLength).toBe(1);
  });

  it('exposes the definition and an Inline component', () => {
    const definition: WizardDefinition<[]> = () => () => null;
    const wizard = createWizard('ExposedDefinitionWizard', definition);
    const { definition: exposedDefinition, Inline } = wizard as unknown as { definition: unknown; Inline: unknown; };
    expect(exposedDefinition).toBe(definition);
    expect(Inline).toBeDefined();
    expect(wizard.name).toBe('ExposedDefinitionWizard');
  });
});
