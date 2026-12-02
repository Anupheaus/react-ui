import type { Meta, StoryObj } from '@storybook/react-webpack5';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { expect, screen, waitFor, within } from 'storybook/test';
import type { ListItemClickEvent, ReactListItem } from '../../models';
import { useBound } from '../../hooks';
import { UIState } from '../../providers/UIStateProvider';
import { Flex } from '../Flex';
import { SplitButton } from './SplitButton';

const meta: Meta<typeof SplitButton> = {
  component: SplitButton,
};
export default meta;

type Story = StoryObj<typeof SplitButton>;

const VISIT_ITEMS: ReactListItem[] = [
  { id: 'assess', text: 'Book an assess visit' },
  { id: 'repair', text: 'Book a repair visit' },
];

const QUOTE_ITEMS: ReactListItem[] = [
  { id: 'whatsapp', text: 'Send via WhatsApp' },
  { id: 'email', text: 'Send via Email' },
  { id: 'pdf', text: 'Download PDF' },
];

const SLOW_ACTION_MS = 3_000;

interface ExampleProps {
  title: string;
  description: string;
  children: ReactNode;
}

function Example({ title, description, children }: ExampleProps) {
  return (
    <Flex isVertical gap={4} disableGrow>
      <strong>{title}</strong>
      <small>{description}</small>
      {children}
    </Flex>
  );
}

function Playground() {
  const [lastAction, setLastAction] = useState('nothing yet');
  const handleClick = useBound((event: ListItemClickEvent) => setLastAction(event.item.text));

  const handleSlowClick = useBound(async (event: ListItemClickEvent) => {
    handleClick(event);
    await new Promise(resolve => setTimeout(resolve, SLOW_ACTION_MS));
  });

  return (
    <Flex isVertical gap={24} width={280} disableGrow>
      <Example title="Split button, default style" description="Filled. The button books a repair visit; the arrow lists both visits.">
        <SplitButton items={VISIT_ITEMS} defaultItemId="repair" onClick={handleClick} />
      </Example>
      <Example title="Split button, bordered style" description="Behaves the same as above; only the look differs.">
        <SplitButton items={VISIT_ITEMS} defaultItemId="repair" variant="bordered" onClick={handleClick} />
      </Example>
      <Example title="Menu button" description="No main action: clicking anywhere on it opens the list.">
        <SplitButton items={QUOTE_ITEMS} label="More actions" variant="bordered" onClick={handleClick} />
      </Example>
      <Example title="Read-only split button" description="Neither half can be clicked.">
        <UIState isReadOnly>
          <SplitButton items={VISIT_ITEMS} defaultItemId="repair" onClick={handleClick} />
        </UIState>
      </Example>
      <Example title="Loading" description="Default, bordered and menu button while their screen is still loading. None can be clicked.">
        <UIState isLoading>
          <Flex isVertical gap={8} disableGrow>
            <SplitButton items={VISIT_ITEMS} defaultItemId="repair" onClick={handleClick} />
            <SplitButton items={VISIT_ITEMS} defaultItemId="repair" variant="bordered" onClick={handleClick} />
            <SplitButton items={QUOTE_ITEMS} label="More actions" variant="bordered" onClick={handleClick} />
          </Flex>
        </UIState>
      </Example>
      <Example title="Busy after a click" description="Click the main button: its action takes three seconds.">
        <SplitButton items={VISIT_ITEMS} defaultItemId="repair" onClick={handleSlowClick} />
      </Example>
      <div data-testid="last-action">Last action: {lastAction}</div>
    </Flex>
  );
}

export const Interactive: Story = {
  render: () => <Playground />,
  play: async ({ canvasElement, userEvent }) => {
    const canvas = within(canvasElement);
    const [mainButton] = canvas.getAllByRole('button', { name: 'Book a repair visit' });
    const [menuButton] = canvas.getAllByRole('button', { name: 'More options' });

    await userEvent.click(menuButton);
    await userEvent.click(await screen.findByText('Book an assess visit'));
    await waitFor(() => expect(canvas.getByTestId('last-action')).toHaveTextContent('Book an assess visit'));
    await expect(mainButton).toHaveTextContent('Book a repair visit');

    await waitFor(() => expect(screen.queryByText('Book an assess visit')).toBeNull());
    await userEvent.click(mainButton);
    await expect(canvas.getByTestId('last-action')).toHaveTextContent('Book a repair visit');
  },
};
