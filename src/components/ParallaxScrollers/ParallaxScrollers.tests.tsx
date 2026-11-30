import { render } from '@testing-library/react';
import { ParallaxSection, ParallaxSectionScroller } from './ParallaxSectionScroller';

describe('ParallaxSectionScroller', () => {
  it('stacks its sections, each with its title above its content', () => {
    const { container } = render(
      <ParallaxSectionScroller className="scroller">
        <ParallaxSection title="Contact" className="section" titleClassName="title">
          <span>Phone</span>
        </ParallaxSection>
        <ParallaxSection title="Address">
          <span>Street</span>
        </ParallaxSection>
      </ParallaxSectionScroller>,
    );

    expect(container.querySelector('parallax-section-scroller')).toHaveClass('scroller');
    const sections = Array.from(container.querySelectorAll('parallax-section'));
    expect(sections).toHaveLength(2);
    expect(sections[0]).toHaveClass('section');
    expect(sections[0].firstElementChild?.tagName.toLowerCase()).toBe('parallax-section-title');
    expect(sections[0].firstElementChild).toHaveClass('title');
    expect(sections[0].firstElementChild?.textContent).toBe('Contact');
    expect(sections[0].textContent).toBe('ContactPhone');
    expect(sections[1].textContent).toBe('AddressStreet');
  });

  it('renders empty when given no sections', () => {
    const { container } = render(<ParallaxSectionScroller />);
    expect(container.querySelector('parallax-section-scroller')?.childElementCount).toBe(0);
  });

  it('renders a section with only a title', () => {
    const { container } = render(<ParallaxSection title="Notes" />);
    expect(container.querySelector('parallax-section')?.textContent).toBe('Notes');
  });
});
