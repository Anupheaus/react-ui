import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import type { ChangeEvent } from 'react';
import { useForm } from './useForm';
import { useFormActions } from './useFormActions';
import { useFormObserver } from './Observer';

const { showSuccess } = vi.hoisted(() => ({ showSuccess: vi.fn() }));

vi.mock('../Notifications', async importOriginal => ({
  ...await importOriginal<typeof import('../Notifications')>(),
  useNotifications: () => ({ showSuccess, showError: vi.fn(), showWarning: vi.fn(), showInfo: vi.fn() }),
}));

interface TestData {
  name: string;
  age: number;
}

describe('useForm', () => {
  it('Field component is returned and is defined', () => {
    const { result } = renderHook(() => useForm<TestData>({ data: { name: 'Alice', age: 30 } }));
    expect(result.current.Field).toBeDefined();
    expect(result.current.Field).not.toBeNull();
  });

  it('Form component is returned and is defined', () => {
    const { result } = renderHook(() => useForm<TestData>({ data: { name: 'Alice', age: 30 } }));
    expect(result.current.Form).toBeDefined();
    expect(result.current.Form).not.toBeNull();
  });

  it('useField is a function', () => {
    const { result } = renderHook(() => useForm<TestData>({ data: { name: 'Alice', age: 30 } }));
    expect(typeof result.current.useField).toBe('function');
  });

  it("useField('name') returns the field value and a setter", () => {
    const { result } = renderHook(() => {
      const form = useForm<TestData>({ data: { name: 'Alice', age: 30 } });
      return form.useField('name');
    });
    expect(result.current.name).toBe('Alice');
    expect(typeof result.current.setName).toBe('function');
    expect(result.current.Field).toBeDefined();
  });

  it('does not throw when data is undefined', () => {
    expect(() => {
      renderHook(() => useForm<TestData>({}));
    }).not.toThrow();
  });
});

// ─── Form lifecycle ───

interface NameInputProps {
  value?: unknown;
  onChange?(newValue: unknown): void;
}

function NameInput({ value, onChange }: NameInputProps) {
  const handleChange = (event: ChangeEvent<HTMLInputElement>) => onChange?.(event.target.value);
  return <input aria-label="name" value={(value ?? '') as string} onChange={handleChange} />;
}

function FormButtons() {
  const { isInForm, save, cancel } = useFormActions();
  return (
    <>
      <span data-testid="is-in-form">{String(isInForm)}</span>
      <button type="button" onClick={save}>save</button>
      <button type="button" onClick={cancel}>cancel</button>
    </>
  );
}

interface PersonFormProps {
  data?: TestData;
  hideNotifications?: boolean;
  onChange?(data: TestData): void;
  onSave?(data: TestData): void;
}

function PersonForm(props: PersonFormProps) {
  const { Form, Field } = useForm<TestData>(props);
  return (
    <Form>
      <Field component={NameInput} field="name" />
      <FormButtons />
    </Form>
  );
}

const ALICE: TestData = { name: 'Alice', age: 30 };

function typeName(name: string) {
  fireEvent.change(screen.getByLabelText('name'), { target: { value: name } });
}

async function typeNameAndSettle(name: string) {
  await act(async () => { typeName(name); });
}

async function clickButton(name: 'save' | 'cancel') {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name }));
  });
}

describe('useForm — Form, save and cancel', () => {
  beforeEach(() => {
    showSuccess.mockClear();
  });

  it('tells children rendered inside the Form that they are in a form', () => {
    render(<PersonForm data={ALICE} />);
    expect(screen.getByTestId('is-in-form')).toHaveTextContent('true');
  });

  it('does not save or notify when nothing has changed', async () => {
    const onSave = vi.fn();
    render(<PersonForm data={ALICE} onSave={onSave} />);
    await clickButton('save');
    await clickButton('cancel');
    expect(onSave).not.toHaveBeenCalled();
    expect(showSuccess).not.toHaveBeenCalled();
  });

  it('saves the edited data and notifies once the form is dirty', async () => {
    const onSave = vi.fn();
    render(<PersonForm data={ALICE} onSave={onSave} />);
    await typeNameAndSettle('Bob');
    await clickButton('save');
    expect(onSave).toHaveBeenCalledWith({ name: 'Bob', age: 30 });
    expect(showSuccess).toHaveBeenCalledWith('Changes have been saved.');

    // Saving clears the dirty flag, so a second save does nothing
    await clickButton('save');
    expect(onSave).toHaveBeenCalledTimes(1);
  });

  it('discards changes on cancel and notifies', async () => {
    const onSave = vi.fn();
    render(<PersonForm data={ALICE} onSave={onSave} />);
    await typeNameAndSettle('Bob');
    await clickButton('cancel');
    expect(showSuccess).toHaveBeenCalledWith('Changes have been discarded.');

    // Cancelling clears the dirty flag, so saving now does nothing
    await clickButton('save');
    expect(onSave).not.toHaveBeenCalled();
  });

  it('does not notify on save or cancel when hideNotifications is set', async () => {
    const onSave = vi.fn();
    render(<PersonForm data={ALICE} onSave={onSave} hideNotifications />);
    await typeNameAndSettle('Bob');
    await clickButton('save');
    await typeNameAndSettle('Carl');
    await clickButton('cancel');
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(showSuccess).not.toHaveBeenCalled();
  });

  it('hands edits to onChange when onChange is provided', async () => {
    const onChange = vi.fn();
    render(<PersonForm data={ALICE} onChange={onChange} />);
    await typeNameAndSettle('Bob');
    expect(onChange).toHaveBeenCalledWith({ name: 'Bob', age: 30 });
  });

  it('does not save when there is no data even if the form is dirty', async () => {
    const onSave = vi.fn();
    const onChange = vi.fn();
    render(<PersonForm onChange={onChange} onSave={onSave} />);
    await typeNameAndSettle('Bob');
    expect(onChange).toHaveBeenCalledWith({ name: 'Bob' });
    await clickButton('save');
    expect(onSave).not.toHaveBeenCalled();
  });
});

describe('useFormActions — outside a Form', () => {
  it('reports it is not in a form and its save and cancel resolve without doing anything', async () => {
    const { result } = renderHook(() => useFormActions());
    expect(result.current.isInForm).toBe(false);
    await expect(result.current.save()).resolves.toBeUndefined();
    await expect(result.current.cancel()).resolves.toBeUndefined();
  });
});

interface ObservedFormsProps {
  onReady(getIsDirty: () => boolean): void;
}

function ObservedForms({ onReady }: ObservedFormsProps) {
  const { FormObserver, getIsDirty } = useFormObserver();
  onReady(getIsDirty);
  return (
    <FormObserver>
      <PersonForm data={ALICE} hideNotifications />
    </FormObserver>
  );
}

describe('useFormObserver', () => {
  it('is dirty while a form beneath it has unsaved changes', async () => {
    let getIsDirty: () => boolean = () => false;
    const captureGetIsDirty = (delegate: () => boolean) => { getIsDirty = delegate; };
    render(<ObservedForms onReady={captureGetIsDirty} />);
    expect(getIsDirty()).toBe(false);

    await typeNameAndSettle('Bob');
    expect(getIsDirty()).toBe(true);

    // Further edits to the same form do not register it twice, so one save cleans it
    await typeNameAndSettle('Bobby');
    await clickButton('save');
    expect(getIsDirty()).toBe(false);

    await typeNameAndSettle('Carl');
    expect(getIsDirty()).toBe(true);
    await clickButton('cancel');
    expect(getIsDirty()).toBe(false);
  });
});
