import { render } from '@testing-library/react';
import { vi } from 'vitest';
import { Grid } from './Grid';
import { GridCell } from './GridCell';
import { GridSpec } from './GridSpec';

const CONTAINER_WIDTH = 600;

function getGridElement(container: HTMLElement): HTMLElement {
  const element = container.querySelector('grid');
  if (element == null) throw new Error('The grid element was not rendered.');
  return element as HTMLElement;
}

/** React reports render errors to jsdom as uncaught errors; swallow them so the expected throws do not flood the output. */
function suppressUncaughtRenderErrors(event: ErrorEvent): void {
  event.preventDefault();
}

beforeEach(() => {
  window.addEventListener('error', suppressUncaughtRenderErrors);
});

afterEach(() => {
  window.removeEventListener('error', suppressUncaughtRenderErrors);
  vi.restoreAllMocks();
});

describe('Grid', () => {
  it('renders its cells inside a grid element using the default number of columns', () => {
    const { container, getByText } = render(
      <Grid columns={3}>
        <GridCell>first</GridCell>
        <GridCell>second</GridCell>
      </Grid>,
    );

    const grid = getGridElement(container);
    expect(grid.style.gridTemplateColumns).toBe('repeat(3, 1fr)');
    expect(grid.querySelectorAll('grid-cell')).toHaveLength(2);
    expect(getByText('first').tagName.toLowerCase()).toBe('grid-cell');
  });

  it('uses a custom tag name and class name', () => {
    const { container } = render(<Grid columns={1} tagName="my-grid" className="custom-grid" />);

    const grid = container.querySelector('my-grid');
    expect(grid).not.toBeNull();
    expect(grid).toHaveClass('custom-grid');
  });

  it('applies a numeric gap as row and column gaps', () => {
    const { container } = render(<Grid columns={2} gap={12} />);

    const grid = getGridElement(container);
    expect(grid.style.rowGap).toBe('12px');
    expect(grid.style.columnGap).toBe('12px');
    expect(grid).not.toHaveClass('gap-fields');
  });

  it('uses the theme gap class when the gap is "fields"', () => {
    const { container } = render(<Grid columns={2} gap="fields" />);

    const grid = getGridElement(container);
    expect(grid).toHaveClass('gap-fields');
    expect(grid.style.rowGap).toBe('');
  });

  it('switches to the column count of a spec whose width matches the container width', () => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(CONTAINER_WIDTH);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(100);

    const { container } = render(
      <Grid columns={1}>
        <GridSpec width={CONTAINER_WIDTH} columns={2} />
        <GridSpec width={900} columns={3} />
      </Grid>,
    );

    expect(getGridElement(container).style.gridTemplateColumns).toBe('repeat(2, 1fr)');
  });

  it('uses the largest spec whose width is at most the container width', () => {
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(100);
    const widthSpy = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(700);

    const { container, unmount } = render(
      <Grid columns={1}>
        <GridSpec width={600} columns={2} />
        <GridSpec width={900} columns={3} />
      </Grid>,
    );
    expect(getGridElement(container).style.gridTemplateColumns).toBe('repeat(2, 1fr)');
    unmount();

    widthSpy.mockReturnValue(1000);
    const { container: wideContainer } = render(
      <Grid columns={1}>
        <GridSpec width={600} columns={2} />
        <GridSpec width={900} columns={3} />
      </Grid>,
    );
    expect(getGridElement(wideContainer).style.gridTemplateColumns).toBe('repeat(3, 1fr)');
  });

  it('uses the default column count when the container is narrower than every spec', () => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(400);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(100);

    const { container } = render(
      <Grid columns={1}>
        <GridSpec width={600} columns={2} />
      </Grid>,
    );

    expect(getGridElement(container).style.gridTemplateColumns).toBe('repeat(1, 1fr)');
  });

  it('falls back to the default column count when a spec is removed', () => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(CONTAINER_WIDTH);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(100);

    const { container, rerender } = render(
      <Grid columns={1}>
        <GridSpec width={CONTAINER_WIDTH} columns={4} />
      </Grid>,
    );
    expect(getGridElement(container).style.gridTemplateColumns).toBe('repeat(4, 1fr)');

    rerender(<Grid columns={1} />);

    expect(getGridElement(container).style.gridTemplateColumns).toBe('repeat(1, 1fr)');
  });

  it('throws when a GridCell is rendered outside a Grid', () => {
    vi.spyOn(console, 'error').mockImplementation(() => void 0);
    expect(() => render(<GridCell>orphan</GridCell>)).toThrow('GridCell must be used inside a Grid component.');
  });

  it('throws when a GridSpec is rendered outside a Grid', () => {
    vi.spyOn(console, 'error').mockImplementation(() => void 0);
    expect(() => render(<GridSpec width={100} columns={2} />)).toThrow('GridSpec must be used inside a Grid component.');
  });
});
