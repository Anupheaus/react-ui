import { createWindow } from './createWindow';
import { windowsDefinitionsManager } from './WindowDefinitionsManager';
import type { WindowDefinition } from './WindowsModels';

interface Point {
  x: number;
  y: number;
}

describe('createWindow', () => {
  it('names the window component and registers its definition globally', () => {
    const definition: WindowDefinition<[]> = () => () => null;

    const NamedWindow = createWindow('CreateWindowNamedWindow', definition);

    expect(NamedWindow.name).toBe('CreateWindowNamedWindow');
    expect(windowsDefinitionsManager.getGlobalDefinition('CreateWindowNamedWindow')).toEqual({ definition, doNotPersist: false, dialogOnly: false });
  });

  it('registers the persistence and dialog-only options', () => {
    const DialogWindow = createWindow('CreateWindowDialogOnlyWindow', () => () => null, { dialogOnly: true, doNotPersist: true });

    expect((DialogWindow as unknown as { dialogOnly?: boolean; }).dialogOnly).toBe(true);
    expect(windowsDefinitionsManager.getGlobalDefinition('CreateWindowDialogOnlyWindow')).toEqual(expect.objectContaining({ doNotPersist: true, dialogOnly: true }));
  });

  it('counts no arguments for a window without any', () => {
    expect(createWindow('CreateWindowNoArgs', () => () => null).argsLength).toBe(0);
  });

  it('counts the arguments of the inner function of an arrow definition', () => {
    const TwoArgsWindow = createWindow('CreateWindowTwoArgs', () => (first: string, second: number) => <span>{first}{second}</span>);

    expect(TwoArgsWindow.argsLength).toBe(2);
  });

  it('counts destructured and optional arguments as one each', () => {
    const DestructuredWindow = createWindow('CreateWindowDestructured', () => ({ x, y }: Point, { length }: string[], suffix?: string) => (
      <span>{x}{y}{length}{suffix}</span>
    ));

    expect(DestructuredWindow.argsLength).toBe(3);
  });

  it('ignores commas and brackets inside string defaults', () => {
    const StringDefaultsWindow = createWindow('CreateWindowStringDefaults', () => (label: string = 'a,b', title: string = "c(d,e", suffix: string = `f),g`) => (
      <span>{label}{title}{suffix}</span>
    ));

    expect(StringDefaultsWindow.argsLength).toBe(3);
  });

  it('ignores commas inside nested array and object defaults', () => {
    const NestedDefaultsWindow = createWindow('CreateWindowNestedDefaults', () => (values: number[] = [1, 2, 3], point: Point = { x: 1, y: 2 }) => (
      <span>{values.length}{point.x}</span>
    ));

    expect(NestedDefaultsWindow.argsLength).toBe(2);
  });

  it('counts the arguments of the inner function of a function definition', () => {
    const FunctionWindow = createWindow('CreateWindowFunctionDefinition', function definition() {
      return function content(first: string, second: string, third: string) {
        return <span>{first}{second}{third}</span>;
      };
    });

    expect(FunctionWindow.argsLength).toBe(3);
  });
});
