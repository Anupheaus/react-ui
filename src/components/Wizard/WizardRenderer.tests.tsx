import type { ComponentType } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createWizard } from './createWizard';
import type { InlineWizardProps } from './createInlineWizard';
import type { WizardDefinitionUtils } from './WizardModels';

type InlineComponent = ComponentType<InlineWizardProps<unknown[], string | undefined>>;

const getInline = (wizard: unknown): InlineComponent => (wizard as { Inline: InlineComponent }).Inline;

const getVisibleStepText = (container: HTMLElement): string | undefined | null => container.querySelector('[aria-hidden="false"]')?.textContent;

describe('WizardContentComponent', () => {
  it('passes the wizard args through to the inner definition', async () => {
    const wizard = createWizard('RendererArgsWizard', ({ Wizard, Step }) => (name: string, count: number) => (
      <Wizard title="Args">
        <Step id="s1">{`${name}-${count}`}</Step>
      </Wizard>
    ));
    const Inline = getInline(wizard);
    render(<Inline args={['alpha', 3]} />);
    expect(await screen.findByText('alpha-3')).toBeInTheDocument();
  });

  it('exposes moveNext / moveBack utils that drive the bound Wizard', async () => {
    let capturedUtils: WizardDefinitionUtils | undefined;
    const wizard = createWizard('RendererNavWizard', utils => () => {
      capturedUtils = utils;
      const { Wizard, Step } = utils;
      return (
        <Wizard title="Nav">
          <Step id="s1">First step</Step>
          <Step id="s2">Second step</Step>
        </Wizard>
      );
    });
    const Inline = getInline(wizard);
    const { container } = render(<Inline />);
    await waitFor(() => expect(getVisibleStepText(container)).toContain('First step'));

    capturedUtils!.moveNext();
    await waitFor(() => expect(getVisibleStepText(container)).toContain('Second step'));

    capturedUtils!.moveBack();
    await waitFor(() => expect(getVisibleStepText(container)).toContain('First step'));
  });

  it('exposes setNextIsEnabled / setBackIsEnabled utils that toggle the actions', async () => {
    let capturedUtils: WizardDefinitionUtils | undefined;
    const moveNextSpy = vi.fn();
    const wizard = createWizard('RendererEnableWizard', utils => () => {
      capturedUtils = utils;
      const { Wizard, Step, Actions } = utils;
      return (
        <Wizard title="Enable" onStepChange={moveNextSpy}>
          <Step id="s1">Step A</Step>
          <Step id="s2">Step B</Step>
          <Step id="s3">Step C</Step>
          <Actions />
        </Wizard>
      );
    });
    const Inline = getInline(wizard);
    const { container } = render(<Inline />);
    await waitFor(() => expect(getVisibleStepText(container)).toContain('Step A'));

    capturedUtils!.setNextIsEnabled(false);
    fireEvent.click((await screen.findByText('Next')).closest('button')!);
    await new Promise(resolve => setTimeout(resolve, 50));
    expect(getVisibleStepText(container)).toContain('Step A');

    capturedUtils!.setNextIsEnabled(true);
    fireEvent.click((await screen.findByText('Next')).closest('button')!);
    await waitFor(() => expect(getVisibleStepText(container)).toContain('Step B'));
    expect(moveNextSpy).toHaveBeenCalledWith('s2');

    capturedUtils!.setBackIsEnabled(false);
    fireEvent.click((await screen.findByText('Back')).closest('button')!);
    await new Promise(resolve => setTimeout(resolve, 50));
    expect(getVisibleStepText(container)).toContain('Step B');
  });

  it('navigation utils are safe no-ops when no Wizard has been rendered', () => {
    let capturedUtils: WizardDefinitionUtils | undefined;
    const wizard = createWizard('RendererNoWizard', utils => () => {
      capturedUtils = utils;
      return <div>plain content</div>;
    });
    const Inline = getInline(wizard);
    render(<Inline />);
    expect(screen.getByText('plain content')).toBeInTheDocument();

    expect(() => {
      capturedUtils!.moveNext();
      capturedUtils!.moveBack();
      capturedUtils!.setNextIsEnabled(false);
      capturedUtils!.setBackIsEnabled(false);
    }).not.toThrow();
  });

  it('close() forwards the response to the render context close', async () => {
    const onClose = vi.fn();
    let capturedUtils: WizardDefinitionUtils | undefined;
    const wizard = createWizard('RendererCloseWizard', utils => () => {
      capturedUtils = utils;
      return <div>closable</div>;
    });
    const Inline = getInline(wizard);
    render(<Inline onClose={onClose} />);

    await capturedUtils!.close('cancelled');

    expect(onClose).toHaveBeenCalledWith('cancelled');
  });
});
