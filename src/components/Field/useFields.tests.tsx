import { act, fireEvent, render, screen } from '@testing-library/react';
import type { ChangeEvent } from 'react';
import { useFields } from './useFields';

interface Person {
  name?: string;
  nickname?: string;
}

interface ValueInputProps {
  value?: unknown;
  onChange?(newValue: unknown): void;
}

const CLEAR_TEXT = '';

// Clearing the input reports undefined, the way an optional field reports "no value".
function ValueInput({ value, onChange }: ValueInputProps) {
  const handleChange = (event: ChangeEvent<HTMLInputElement>) => onChange?.(event.target.value === CLEAR_TEXT ? undefined : event.target.value);
  return <input aria-label="value" value={(value ?? '') as string} onChange={handleChange} />;
}

interface EditorProps {
  person: Person;
  defaultName?: string;
  onChange?(person: Person | undefined): void;
}

function Editor({ person, defaultName, onChange }: EditorProps) {
  const { Field } = useFields<Person>(person, onChange);
  return <Field component={ValueInput} field="name" defaultValue={defaultName} />;
}

function getInput(): HTMLInputElement {
  return screen.getByLabelText('value');
}

describe('useFields', () => {
  it('shows the bound property and reports edits merged into the source', async () => {
    const onChange = vi.fn();
    render(<Editor person={{ name: 'Ann', nickname: 'A' }} onChange={onChange} />);
    expect(getInput()).toHaveValue('Ann');
    await act(async () => {
      fireEvent.change(getInput(), { target: { value: 'Bea' } });
    });
    expect(getInput()).toHaveValue('Bea');
    expect(onChange).toHaveBeenLastCalledWith({ name: 'Bea', nickname: 'A' });
  });

  it('removes the property from the source when the field is set to undefined', async () => {
    const onChange = vi.fn();
    render(<Editor person={{ name: 'Ann', nickname: 'A' }} onChange={onChange} />);
    await act(async () => {
      fireEvent.change(getInput(), { target: { value: CLEAR_TEXT } });
    });
    const lastPerson = onChange.mock.lastCall?.[0] as Person;
    expect(lastPerson).toEqual({ nickname: 'A' });
    expect(Object.keys(lastPerson)).not.toContain('name');
  });

  it('shows the default value when the property is missing', () => {
    render(<Editor person={{ nickname: 'A' }} defaultName="Anonymous" />);
    expect(getInput()).toHaveValue('Anonymous');
  });

  it('shows the new value when the source is replaced from outside', async () => {
    const { rerender } = render(<Editor person={{ name: 'Ann' }} />);
    expect(getInput()).toHaveValue('Ann');
    await act(async () => {
      rerender(<Editor person={{ name: 'Cat' }} />);
    });
    expect(getInput()).toHaveValue('Cat');
  });
});
