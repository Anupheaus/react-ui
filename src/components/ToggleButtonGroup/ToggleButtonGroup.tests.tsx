import { useState } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import type { ReactListItem } from '../../models';
import { useValidation } from '../../providers/ValidationProvider';
import { ToggleButtonGroup } from './ToggleButtonGroup';

const SIZES: ReactListItem[] = [
  { id: 'small', text: 'Small' },
  { id: 'medium', text: 'Medium' },
  { id: 'large', text: 'Large', label: 'Extra large' },
];
const REQUIRED_MESSAGE = 'Please select an option';

function getButton(name: string): HTMLElement {
  return screen.getByRole('button', { name });
}

interface HostProps {
  value?: string | string[];
  isOptional?: boolean;
  requiredMessage?: string;
}

/** The group inside a validation scope, with a button that checks it the way a window's Save does. */
function ValidatedHost({ value, isOptional, requiredMessage }: HostProps) {
  const { isValid, ValidateSection } = useValidation('toggle-host');
  const [result, setResult] = useState('not checked');
  const check = () => setResult(isValid() ? 'valid' : 'invalid');
  const group = Array.isArray(value)
    ? <ToggleButtonGroup items={SIZES} value={value} isOptional={isOptional} requiredMessage={requiredMessage} />
    : <ToggleButtonGroup items={SIZES} value={value} isOptional={isOptional} requiredMessage={requiredMessage} />;
  return (
    <>
      <ValidateSection id="sizes">{group}</ValidateSection>
      <button type="button" onClick={check}>Check</button>
      <span data-testid="result">{result}</span>
    </>
  );
}

function checkValidity(): string {
  act(() => { fireEvent.click(screen.getByText('Check')); });
  return screen.getByTestId('result').textContent ?? '';
}

describe('ToggleButtonGroup', () => {
  it('renders a button per item, using the label when one is given', () => {
    render(<ToggleButtonGroup items={SIZES} />);
    expect(getButton('Small')).toBeInTheDocument();
    expect(getButton('Medium')).toBeInTheDocument();
    expect(getButton('Extra large')).toBeInTheDocument();
    expect(screen.queryByText('Large')).toBeNull();
  });

  it('marks only the selected item in single-select mode', () => {
    render(<ToggleButtonGroup items={SIZES} value="medium" />);
    expect(getButton('Medium')).toHaveClass('is-selected');
    expect(getButton('Small')).not.toHaveClass('is-selected');
  });

  it('reports the clicked id in single-select mode and calls the item\'s own click handler', () => {
    const onChange = vi.fn();
    const onItemClick = vi.fn();
    const items = SIZES.map(size => (size.id === 'small' ? { ...size, onClick: onItemClick } : size));
    render(<ToggleButtonGroup items={items} value="medium" onChange={onChange} />);
    fireEvent.click(getButton('Small'));
    expect(onChange).toHaveBeenCalledWith('small');
    expect(onItemClick).toHaveBeenCalledWith(expect.objectContaining({ id: 'small' }));
  });

  it('marks every selected item in multi-select mode', () => {
    render(<ToggleButtonGroup items={SIZES} value={['small', 'large']} />);
    expect(getButton('Small')).toHaveClass('is-selected');
    expect(getButton('Extra large')).toHaveClass('is-selected');
    expect(getButton('Medium')).not.toHaveClass('is-selected');
  });

  it('toggles the clicked id in and out of the selection in multi-select mode', () => {
    const onChange = vi.fn();
    render(<ToggleButtonGroup items={SIZES} value={['small']} onChange={onChange} />);
    fireEvent.click(getButton('Medium'));
    expect(onChange).toHaveBeenLastCalledWith(['small', 'medium']);
    fireEvent.click(getButton('Small'));
    expect(onChange).toHaveBeenLastCalledWith([]);
  });

  it('respects an item\'s own selected flag over the value', () => {
    const items = SIZES.map(size => (size.id === 'large' ? { ...size, isSelected: true } : size));
    render(<ToggleButtonGroup items={items} value="small" />);
    expect(getButton('Extra large')).toHaveClass('is-selected');
  });

  it('asks for a choice when required and nothing is selected', () => {
    render(<ValidatedHost />);
    expect(checkValidity()).toBe('invalid');
    expect(screen.getByText(REQUIRED_MESSAGE)).toBeInTheDocument();
  });

  it('treats an empty multi-select as nothing selected', () => {
    render(<ValidatedHost value={[]} requiredMessage="Choose at least one size" />);
    expect(checkValidity()).toBe('invalid');
    expect(screen.getByText('Choose at least one size')).toBeInTheDocument();
  });

  it('is valid when required and something is selected', () => {
    render(<ValidatedHost value={['small']} />);
    expect(checkValidity()).toBe('valid');
  });

  it('is valid with nothing selected when optional', () => {
    render(<ValidatedHost isOptional />);
    expect(checkValidity()).toBe('valid');
  });
});
