import { render, screen } from '@testing-library/react';
import { AssistiveLabelPhoneForm, LONG_ERROR } from './AssistiveLabelPhoneForm';

const PHONE_WIDTH = 320;

describe('AssistiveLabelPhoneForm', () => {
  it('renders a phone screen of the given width holding three labelled fields', () => {
    const { container } = render(<AssistiveLabelPhoneForm width={PHONE_WIDTH} />);
    const phone = container.querySelector('phone-screen') as HTMLElement;
    expect(phone).not.toBeNull();
    expect(phone.style.width).toBe(`${PHONE_WIDTH}px`);
    expect(screen.getByText('Reason')).toBeInTheDocument();
    expect(screen.getByText('Link')).toBeInTheDocument();
    expect(screen.getByText('Notes')).toBeInTheDocument();
  });

  it('shows the long error on both error fields and the unbroken hint on the link field', () => {
    render(<AssistiveLabelPhoneForm width={PHONE_WIDTH} />);
    expect(screen.getAllByText(LONG_ERROR)).toHaveLength(2);
    expect(screen.getByText(/^https:\/\/example\.com\//)).toBeInTheDocument();
  });

  it('places the notes field inside a shrink-to-fit box', () => {
    const { container } = render(<AssistiveLabelPhoneForm width={PHONE_WIDTH} />);
    const shrinkToFit = container.querySelector('shrink-to-fit') as HTMLElement;
    expect(shrinkToFit.textContent).toContain('Notes');
  });
});
