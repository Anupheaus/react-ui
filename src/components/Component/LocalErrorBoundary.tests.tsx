import { render } from '@testing-library/react';
import type { Error as CommonError } from '@anupheaus/common';
import { LocalErrorBoundary } from './LocalErrorBoundary';

// LocalErrorBoundary renders its children until one throws, then renders whatever onError returns for that error.

interface ThrowerProps {
  shouldThrow: boolean;
}

function Thrower({ shouldThrow }: ThrowerProps) {
  if (shouldThrow) throw new Error('Could not load the customer');
  return <span>customer</span>;
}

describe('LocalErrorBoundary', () => {
  afterEach(() => { vi.restoreAllMocks(); });

  it('renders its children while nothing throws', () => {
    const onError = vi.fn(() => null);
    const { getByText } = render(<LocalErrorBoundary onError={onError}><Thrower shouldThrow={false} /></LocalErrorBoundary>);
    expect(getByText('customer')).toBeInTheDocument();
    expect(onError).not.toHaveBeenCalled();
  });

  it('renders nothing when it has no children', () => {
    const { container } = render(<LocalErrorBoundary onError={() => null} />);
    expect(container.innerHTML).toBe('');
  });

  it('renders what onError returns, given the thrown error', () => {
    vi.spyOn(console, 'error').mockImplementation(() => void 0);
    const onError = vi.fn((error: CommonError) => <span role="alert">{error.message}</span>);
    const { getByRole, queryByText } = render(<LocalErrorBoundary onError={onError}><Thrower shouldThrow /></LocalErrorBoundary>);

    expect(getByRole('alert').textContent).toBe('Could not load the customer');
    expect(queryByText('customer')).toBeNull();
    expect(onError).toHaveBeenCalled();
  });
});
