import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { useContext, useEffect } from 'react';
import { Error as CommonError } from '@anupheaus/common';
import { ErrorTooltip } from './ErrorTooltip';
import { ErrorPanel } from './ErrorPanel';
import { Dialogs } from '../../components/Dialog';
import { TooltipContext } from '../../components/Tooltip/TooltipContext';
import { ThemeContext } from '../../theme/ThemeContext';
import { DefaultTheme } from '../../theme/themes';
import { useInternalErrors } from '../useInternalErrors';
import { ErrorContexts } from '../ErrorContexts';

function createError(): CommonError {
  return new CommonError({ title: 'Save failed', message: 'The server rejected the record.' });
}

// Reports an error to the nearest ErrorBoundary once mounted, as a failing child component would.
function FailingChild(): null {
  const { recordError } = useInternalErrors();
  useEffect(() => {
    recordError(new CommonError({ title: 'Render failed', message: 'Could not draw the widget.' }), false);
  }, [recordError]);
  return null;
}

function TooltipReader() {
  const { content, showArrow } = useContext(TooltipContext);
  const { theme } = useContext(ThemeContext);
  return (
    <div data-testid="tooltip" data-arrow={String(showArrow)} data-background={theme.tooltip.backgroundColor}>
      {content}
    </div>
  );
}

describe('ErrorTooltip', () => {
  it('gives its children a tooltip with the error title and message', () => {
    render(<ErrorTooltip error={createError()}><TooltipReader /></ErrorTooltip>);

    const tooltip = screen.getByTestId('tooltip');
    expect(tooltip).toHaveTextContent('Save failed');
    expect(tooltip).toHaveTextContent('The server rejected the record.');
    expect(tooltip).toHaveAttribute('data-arrow', 'true');
  });

  it('styles the tooltip with the error tooltip colours', () => {
    render(<ErrorTooltip error={createError()}><TooltipReader /></ErrorTooltip>);
    expect(screen.getByTestId('tooltip')).toHaveAttribute('data-background', DefaultTheme.errorTooltip.backgroundColor);
  });
});

describe('ErrorPanel', () => {
  it('renders its children when nothing has gone wrong', () => {
    render(<ErrorPanel><span>healthy content</span></ErrorPanel>);
    expect(screen.getByText('healthy content')).toBeInTheDocument();
  });

  it('replaces its children with an error button when a child reports an error', async () => {
    render(<ErrorPanel><span>sibling content</span><FailingChild /></ErrorPanel>);

    await waitFor(() => expect(screen.getByRole('button', { name: /Error/ })).toBeInTheDocument());
    expect(screen.queryByText('sibling content')).toBeNull();
  });

  it('shows a provided error straight away, with the default icon and label', () => {
    const { container } = render(<ErrorPanel error={createError()}><span>hidden content</span></ErrorPanel>);
    expect(screen.queryByText('hidden content')).toBeNull();
    expect(container.querySelector('error')).toHaveTextContent('Error');
  });

  it('uses a custom icon', () => {
    render(<ErrorPanel error={createError()} icon={<span data-testid="custom-icon" />} />);
    expect(screen.getByTestId('custom-icon')).toBeInTheDocument();
  });

  it('opens a dialog with the error message when the error button is clicked', async () => {
    render(<Dialogs><ErrorPanel error={createError()} /></Dialogs>);

    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /Error/ })); });

    expect(await screen.findByText('The server rejected the record.')).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});

describe('useInternalErrors', () => {
  it('gives the recordError of the nearest error boundary', () => {
    const recordError = vi.fn();
    const { result } = renderHook(() => useInternalErrors(), {
      wrapper: ({ children }: { children: ReactNode }) => <ErrorContexts.recordErrors.Provider value={{ isValid: true, recordError }}>{children}</ErrorContexts.recordErrors.Provider>,
    });
    const error = createError();

    result.current.recordError(error, false);

    expect(recordError).toHaveBeenCalledWith(error, false);
  });

  it('gives a no-op recordError outside an error boundary', () => {
    const { result } = renderHook(() => useInternalErrors());
    expect(() => result.current.recordError(createError(), true)).not.toThrow();
  });
});
