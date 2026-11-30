import { act, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { UIState } from '../UIStateProvider';
import { useValidation } from './useValidation';

type ValidationApi = ReturnType<typeof useValidation>;

interface FieldProps {
  name: string;
  value?: string;
}

/** A field with its own useValidation, so it reports up to whichever section or form contains it. */
function Field({ name, value }: FieldProps) {
  const { validate } = useValidation();
  const { error } = validate(({ validateRequired }) => validateRequired(value, true, `${name} is required`));
  return <div data-testid={`error-${name}`}>{error ?? ''}</div>;
}

interface MessageFieldProps {
  message: string;
}

/** A field that is always invalid with the given message, so the message can change while the field stays invalid. */
function MessageField({ message }: MessageFieldProps) {
  const { validate } = useValidation();
  validate(() => message);
  return null;
}

interface FormProps {
  onApi(api: ValidationApi): void;
  sectionId?: string;
  children: ReactNode;
}

function Form({ onApi, sectionId, children }: FormProps) {
  const api = useValidation();
  onApi(api);
  const { ValidateSection } = api;
  return <ValidateSection id={sectionId}>{children}</ValidateSection>;
}

function captureApi() {
  const captured: { current?: ValidationApi } = {};
  return { captured, onApi: (api: ValidationApi) => { captured.current = api; } };
}

describe('ValidateSection', () => {
  it('reports a section as invalid while a field inside it has an error', () => {
    const { captured, onApi } = captureApi();
    const { rerender } = render(<Form onApi={onApi} sectionId="address"><Field name="street" /></Form>);

    expect(captured.current?.getInvalidSections()).toEqual(['address']);
    expect(captured.current?.getErrors().map(({ message }) => message)).toEqual(['street is required']);

    rerender(<Form onApi={onApi} sectionId="address"><Field name="street" value="1 High Street" /></Form>);

    expect(captured.current?.getInvalidSections()).toEqual([]);
    expect(captured.current?.getErrors()).toEqual([]);
  });

  it('gives a section an id when none is provided', () => {
    const { captured, onApi } = captureApi();
    render(<Form onApi={onApi}><Field name="street" /></Form>);

    const [sectionId] = captured.current?.getInvalidSections() ?? [];
    expect(typeof sectionId).toBe('string');
    expect(sectionId.length).toBeGreaterThan(0);
  });

  it('shows the errors of fields inside the section once the form highlights its errors', () => {
    const { captured, onApi } = captureApi();
    render(<Form onApi={onApi} sectionId="address"><Field name="street" /><Field name="town" value="Leeds" /></Form>);
    expect(screen.getByTestId('error-street')).toHaveTextContent('');

    let isValid: boolean | undefined;
    act(() => { isValid = captured.current?.isValid(); });

    expect(isValid).toBe(false);
    expect(screen.getByTestId('error-street')).toHaveTextContent('street is required');
    expect(screen.getByTestId('error-town')).toHaveTextContent('');
  });

  it('withdraws the errors of a field that is removed from the section', () => {
    const { captured, onApi } = captureApi();
    const { rerender } = render(<Form onApi={onApi} sectionId="address"><Field key="street" name="street" /><Field key="town" name="town" /></Form>);
    expect(captured.current?.getErrors()).toHaveLength(2);

    rerender(<Form onApi={onApi} sectionId="address"><Field key="town" name="town" /></Form>);

    expect(captured.current?.getErrors().map(({ message }) => message)).toEqual(['town is required']);
  });

  it('withdraws the section and its fields\' errors when the section is unmounted with its fields', () => {
    const { captured, onApi } = captureApi();
    function Toggle({ isShown }: { isShown: boolean }) {
      const api = useValidation();
      onApi(api);
      const { ValidateSection } = api;
      if (!isShown) return null;
      return <ValidateSection id="address"><Field name="street" /><Field name="town" /></ValidateSection>;
    }
    const { rerender } = render(<Toggle isShown />);
    expect(captured.current?.getInvalidSections()).toEqual(['address']);
    expect(captured.current?.getErrors()).toHaveLength(2);

    rerender(<Toggle isShown={false} />);

    expect(captured.current?.getInvalidSections()).toEqual([]);
    expect(captured.current?.getErrors()).toEqual([]);
    let isValid: boolean | undefined;
    act(() => { isValid = captured.current?.isValid(); });
    expect(isValid).toBe(true);
  });

  it('passes a changed error message for a field that stays invalid up to the form', () => {
    const { captured, onApi } = captureApi();
    const { rerender } = render(<Form onApi={onApi} sectionId="address"><MessageField message="street is required" /></Form>);
    expect(captured.current?.getErrors().map(({ message }) => message)).toEqual(['street is required']);

    rerender(<Form onApi={onApi} sectionId="address"><MessageField message="street is too short" /></Form>);

    expect(captured.current?.getErrors().map(({ message }) => message)).toEqual(['street is too short']);
  });

  it('passes a changed error message through a nested form to the outer form', () => {
    const outer = captureApi();
    const inner = captureApi();
    function Nested({ message }: MessageFieldProps) {
      return (
        <Form onApi={outer.onApi} sectionId="outer">
          <Form onApi={inner.onApi} sectionId="inner">
            <MessageField message={message} />
          </Form>
        </Form>
      );
    }
    const { rerender } = render(<Nested message="street is required" />);
    expect(outer.captured.current?.getErrors().map(({ message }) => message)).toEqual(['street is required']);

    rerender(<Nested message="street is too short" />);

    expect(inner.captured.current?.getErrors().map(({ message }) => message)).toEqual(['street is too short']);
    expect(outer.captured.current?.getErrors().map(({ message }) => message)).toEqual(['street is too short']);
  });

  it('keeps the outer form up to date as a nested field becomes invalid and valid again', () => {
    const outer = captureApi();
    const inner = captureApi();
    function Nested({ value }: { value?: string }) {
      return (
        <Form onApi={outer.onApi} sectionId="outer">
          <Form onApi={inner.onApi} sectionId="inner">
            <Field name="street" value={value} />
          </Form>
        </Form>
      );
    }
    const { rerender } = render(<Nested value="1 High Street" />);
    expect(outer.captured.current?.getErrors()).toEqual([]);
    expect(outer.captured.current?.getInvalidSections()).toEqual([]);

    rerender(<Nested />);
    expect(outer.captured.current?.getErrors().map(({ message }) => message)).toEqual(['street is required']);
    expect(outer.captured.current?.getInvalidSections()).toEqual(expect.arrayContaining(['inner', 'outer']));

    rerender(<Nested value="2 Low Road" />);
    expect(outer.captured.current?.getErrors()).toEqual([]);
    expect(outer.captured.current?.getInvalidSections()).toEqual([]);
  });

  it('passes errors up through a nested form to the outer form', () => {
    const outer = captureApi();
    const inner = captureApi();
    render(
      <Form onApi={outer.onApi} sectionId="outer">
        <Form onApi={inner.onApi} sectionId="inner">
          <Field name="street" />
        </Form>
      </Form>,
    );

    expect(inner.captured.current?.getErrors()).toHaveLength(1);
    expect(outer.captured.current?.getErrors().map(({ message }) => message)).toEqual(['street is required']);
    expect(outer.captured.current?.getInvalidSections()).toEqual(['inner', 'outer']);
  });
});

describe('useValidation — read-only and async validation', () => {
  it('does not validate while read-only, unless forceEnable is set', () => {
    const forced = captureApi();
    const readOnly = captureApi();
    function ForcedForm({ onApi }: { onApi(api: ValidationApi): void }) {
      const api = useValidation({ forceEnable: true });
      onApi(api);
      api.validate(({ validateRequired }) => validateRequired('', true));
      return null;
    }
    function ReadOnlyForm({ onApi }: { onApi(api: ValidationApi): void }) {
      const api = useValidation();
      onApi(api);
      api.validate(({ validateRequired }) => validateRequired(Number.NaN, true));
      return null;
    }

    render(
      <UIState isReadOnly>
        <ForcedForm onApi={forced.onApi} />
        <ReadOnlyForm onApi={readOnly.onApi} />
      </UIState>,
    );

    expect(readOnly.captured.current?.getErrors()).toEqual([]);
    expect(forced.captured.current?.getErrors().map(({ message }) => message)).toEqual(['This field is required']);
  });

  it('removes an existing error when the form becomes read-only', () => {
    const { captured, onApi } = captureApi();
    function ValidatedForm() {
      const api = useValidation();
      onApi(api);
      api.validate(({ validateRequired }) => validateRequired(undefined, true));
      return null;
    }
    const { rerender } = render(<UIState isReadOnly={false}><ValidatedForm /></UIState>);
    expect(captured.current?.getErrors()).toHaveLength(1);

    rerender(<UIState isReadOnly><ValidatedForm /></UIState>);

    expect(captured.current?.getErrors()).toEqual([]);
  });

  it('shows a pending message for an async validator and then its result', async () => {
    let resolveValidation: (message: string) => void = () => void 0;
    let enableErrors: () => void = () => void 0;
    function AsyncField() {
      const { validate } = useValidation();
      const result = validate(() => new Promise<string>(resolve => { resolveValidation = resolve; }));
      enableErrors = result.enableErrors;
      return <div data-testid="async-error">{result.error ?? ''}</div>;
    }
    render(<AsyncField />);

    act(() => { enableErrors(); });
    expect(screen.getByTestId('async-error')).toHaveTextContent('Validation result pending...');

    await act(async () => { resolveValidation('Name already taken'); });

    expect(screen.getByTestId('async-error')).toHaveTextContent('Name already taken');
  });

  it('ignores enableErrors while read-only', () => {
    let enableErrors: () => void = () => void 0;
    function ReadOnlyField() {
      const { validate } = useValidation({ forceEnable: true });
      const result = validate(({ validateRequired }) => validateRequired(undefined, true));
      enableErrors = result.enableErrors;
      return <div data-testid="read-only-error">{result.error ?? ''}</div>;
    }
    render(<UIState isReadOnly><ReadOnlyField /></UIState>);

    act(() => { enableErrors(); });

    expect(screen.getByTestId('read-only-error')).toHaveTextContent('');
  });

  it('highlights errors only once', () => {
    const { captured, onApi } = captureApi();
    render(<Form onApi={onApi} sectionId="address"><Field name="street" /></Form>);

    act(() => { captured.current?.highlightValidationErrors(); });
    act(() => { captured.current?.highlightValidationErrors(); });

    expect(screen.getByTestId('error-street')).toHaveTextContent('street is required');
  });
});
