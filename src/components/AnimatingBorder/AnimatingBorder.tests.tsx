import { render } from '@testing-library/react';
import { AnimatingBorder } from './AnimatingBorder';

describe('AnimatingBorder', () => {
  it('has a keyframe that moves the line, written with real CSS property names', () => {
    render(<AnimatingBorder />);
    const css = Array.from(document.querySelectorAll('style')).map(style => style.textContent
      || Array.from(style.sheet?.cssRules ?? []).map(rule => rule.cssText).join(' ')).join(' ');
    // The core orbits from 0, and the halo from 6 units behind it
    expect(css).toMatch(/stroke-dashoffset:\s*-100/);
    expect(css).toMatch(/stroke-dashoffset:\s*-94/);
  });

  it('renders nothing when disabled', () => {
    const { container } = render(<AnimatingBorder isEnabled={false} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('draws a track, a halo and a core, hidden from assistive technology', () => {
    const { container } = render(<AnimatingBorder />);
    expect(container.querySelectorAll('rect')).toHaveLength(3);
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });
});
