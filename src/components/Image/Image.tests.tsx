import { render } from '@testing-library/react';
import { Image } from './Image';

describe('Image', () => {
  it('shows the source as the background image', () => {
    const { container } = render(<Image src="https://example.com/logo.png" className="logo" />);
    const image = container.querySelector<HTMLElement>('image') as HTMLElement;
    expect(image).toHaveClass('logo');
    expect(image.style.backgroundImage).toBe('url(https://example.com/logo.png)');
  });

  it('follows a change of source', () => {
    const { container, rerender } = render(<Image src="first.png" />);
    rerender(<Image src="second.png" />);
    expect((container.querySelector<HTMLElement>('image') as HTMLElement).style.backgroundImage).toBe('url(second.png)');
  });
});
