import type { ComponentType } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createWizard } from './createWizard';
import { createWizardStep } from './createWizardStep';
import type { InlineWizardProps } from './createInlineWizard';
import type { WizardStepDefinitionUtils } from './WizardModels';

type InlineComponent = ComponentType<InlineWizardProps<unknown[], string | undefined>>;

const getInline = (wizard: unknown): InlineComponent => (wizard as { Inline: InlineComponent }).Inline;

const getVisibleStepText = (container: HTMLElement): string | undefined | null => container.querySelector('[aria-hidden="false"]')?.textContent;

const clickButton = async (text: string): Promise<void> => {
  fireEvent.click((await screen.findByText(text)).closest('button')!);
};

describe('createWizardStep', () => {
  it('applies setNextIsEnabled called during render once the step has rendered', async () => {
    const DisabledNextStep = createWizardStep('DisabledNextStep', ({ setNextIsEnabled }) => {
      setNextIsEnabled(false);
      return <div>Locked step</div>;
    });
    const wizard = createWizard('StepRenderCaptureWizard', ({ Wizard, Step, Actions }) => () => (
      <Wizard title="Capture">
        <DisabledNextStep id="locked" />
        <Step id="after">After step</Step>
        <Actions />
      </Wizard>
    ));
    const Inline = getInline(wizard);
    const { container } = render(<Inline />);
    await waitFor(() => expect(getVisibleStepText(container)).toContain('Locked step'));

    await clickButton('Next');
    await new Promise(resolve => setTimeout(resolve, 50));

    expect(getVisibleStepText(container)).toContain('Locked step');
  });

  it('applies setBackIsEnabled called during render once the step has rendered', async () => {
    const NoBackStep = createWizardStep('NoBackStep', ({ setBackIsEnabled }) => {
      setBackIsEnabled(false);
      return <div>No back step</div>;
    });
    const wizard = createWizard('StepBackCaptureWizard', ({ Wizard, Step, Actions }) => () => (
      <Wizard title="Capture back">
        <Step id="first">First step</Step>
        <NoBackStep id="second" />
        <Actions />
      </Wizard>
    ));
    const Inline = getInline(wizard);
    const { container } = render(<Inline />);
    await clickButton('Next');
    await waitFor(() => expect(getVisibleStepText(container)).toContain('No back step'));

    await clickButton('Back');
    await new Promise(resolve => setTimeout(resolve, 50));

    expect(getVisibleStepText(container)).toContain('No back step');
  });

  it('forwards setNextIsEnabled calls made after render straight to the wizard', async () => {
    let stepUtils: WizardStepDefinitionUtils | undefined;
    const ToggleStep = createWizardStep('ToggleStep', utils => {
      stepUtils = utils;
      return <div>Toggle step</div>;
    });
    const wizard = createWizard('StepLiveToggleWizard', ({ Wizard, Step, Actions }) => () => (
      <Wizard title="Toggle">
        <ToggleStep id="toggle" />
        <Step id="next">Next step content</Step>
        <Actions />
      </Wizard>
    ));
    const Inline = getInline(wizard);
    const { container } = render(<Inline />);
    await waitFor(() => expect(getVisibleStepText(container)).toContain('Toggle step'));

    stepUtils!.setNextIsEnabled(false);
    await clickButton('Next');
    await new Promise(resolve => setTimeout(resolve, 50));
    expect(getVisibleStepText(container)).toContain('Toggle step');

    stepUtils!.setNextIsEnabled(true);
    await clickButton('Next');
    await waitFor(() => expect(getVisibleStepText(container)).toContain('Next step content'));

    stepUtils!.setBackIsEnabled(false);
    await clickButton('Back');
    await new Promise(resolve => setTimeout(resolve, 50));
    expect(getVisibleStepText(container)).toContain('Next step content');
  });

  it('calls the onStep callback when the step becomes active', async () => {
    const onStepCallback = vi.fn<(isActive: boolean) => void>();
    const ObservedStep = createWizardStep('ObservedStep', ({ onStep }) => {
      onStep(onStepCallback);
      return <div>Observed step</div>;
    });
    const wizard = createWizard('StepOnStepWizard', ({ Wizard, Step, Actions }) => () => (
      <Wizard title="Observe">
        <Step id="start">Start step</Step>
        <ObservedStep id="observed" />
        <Actions />
      </Wizard>
    ));
    const Inline = getInline(wizard);
    const { container } = render(<Inline />);
    await waitFor(() => expect(getVisibleStepText(container)).toContain('Start step'));
    expect(onStepCallback).not.toHaveBeenCalledWith(true);

    await clickButton('Next');

    await waitFor(() => expect(onStepCallback).toHaveBeenCalledWith(true));
  });

  it('uses the provided label, hideBack and nextLabel props', async () => {
    const LabelledStep = createWizardStep('LabelledStep', () => <div>Labelled step</div>);
    const wizard = createWizard('StepPropsWizard', ({ Wizard, Step, Actions }) => () => (
      <Wizard title="Props">
        <Step id="first">First</Step>
        <LabelledStep id="labelled" label="Labelled" hideBack nextLabel="Continue" />
        <Step id="last">Last</Step>
        <Actions />
      </Wizard>
    ));
    const Inline = getInline(wizard);
    const { container } = render(<Inline />);
    await clickButton('Next');
    await waitFor(() => expect(getVisibleStepText(container)).toContain('Labelled step'));

    expect(screen.getByText('Continue')).toBeInTheDocument();
    expect(screen.queryByText('Back')).toBeNull();
  });
});
