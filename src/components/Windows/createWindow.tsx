import type { AnyFunction, AnyObject } from '@anupheaus/common';
import { createComponent } from '../Component';
import { WindowDefinitionRenderer } from './WindowDefinitionRenderer';
import { windowsDefinitionsManager } from './WindowDefinitionsManager';
import type { ReactUIDialogOnlyWindow, ReactUIWindow, WindowDefinition, WindowDefinitionProps } from './WindowsModels';

const STRING_DELIMITERS = new Set(['\'', '"', '`']);
const OPENING_BRACKETS = new Set(['(', '[', '{']);
const CLOSING_BRACKETS = new Set([')', ']', '}']);
const BACKSLASH = '\\';

/** Returns true when the character at the index is preceded by an odd number of backslashes (i.e. it is escaped). */
function isEscaped(str: string, index: number): boolean {
  let backslashCount = 0;
  for (let charIndex = index - 1; charIndex >= 0 && str[charIndex] === BACKSLASH; charIndex--) backslashCount++;
  return backslashCount % 2 === 1;
}

/** Given the index of a closing string delimiter, returns the index of its opening delimiter. */
function findStringStart(str: string, closingIndex: number): number {
  const delimiter = str[closingIndex];
  for (let charIndex = closingIndex - 1; charIndex >= 0; charIndex--) {
    if (str[charIndex] === delimiter && !isEscaped(str, charIndex)) return charIndex;
  }
  return -1;
}

/** Given the index of an opening string delimiter, returns the index of its closing delimiter. */
function findStringEnd(str: string, openingIndex: number): number {
  const delimiter = str[openingIndex];
  for (let charIndex = openingIndex + 1; charIndex < str.length; charIndex++) {
    if (str[charIndex] === delimiter && !isEscaped(str, charIndex)) return charIndex;
  }
  return str.length;
}

/** Walks backwards from the closing parenthesis of a parameter list to its opening parenthesis, skipping string literals. */
function findParamsStart(str: string, paramsEnd: number): number {
  let depth = 1;
  let charIndex = paramsEnd - 1;
  while (charIndex >= 0) {
    const char = str[charIndex];
    if (STRING_DELIMITERS.has(char)) {
      charIndex = findStringStart(str, charIndex) - 1;
      continue;
    }
    if (char === ')') depth++;
    else if (char === '(') depth--;
    if (depth === 0) return charIndex;
    charIndex--;
  }
  return -1;
}

/** Counts the top-level, comma-separated parameters, ignoring commas inside string literals and nested brackets. */
function countParams(paramsStr: string): number {
  if (paramsStr === '') return 0;
  let bracketDepth = 0;
  let count = 1;
  for (let charIndex = 0; charIndex < paramsStr.length; charIndex++) {
    const char = paramsStr[charIndex];
    if (STRING_DELIMITERS.has(char)) charIndex = findStringEnd(paramsStr, charIndex);
    else if (OPENING_BRACKETS.has(char)) bracketDepth++;
    else if (CLOSING_BRACKETS.has(char)) bracketDepth--;
    else if (char === ',' && bracketDepth === 0) count++;
  }
  return count;
}

/**
 * Parses a function's toString() and returns the parameter count of the last (innermost) function.
 * Handles nested arrow functions and function declarations, e.g. (utils) => (...args) => ...,
 * and ignores commas inside string literals and nested array/object defaults.
 */
function getArgsLengthFromDefinitionString(fn: AnyFunction): number {
  const str = fn.toString();
  const arrow = str.lastIndexOf(') =>');
  const block = str.lastIndexOf(') {');
  const paramsEnd = arrow > block ? arrow : block;
  if (paramsEnd === -1) return 0;
  const paramsStart = findParamsStart(str, paramsEnd);
  return countParams(str.slice(paramsStart + 1, paramsEnd).trim());
}

export interface CreateWindowOptions {
  doNotPersist?: boolean;
  /** When true, the definition can only be used with useDialog, never useWindow (e.g. confirmation dialogs). */
  dialogOnly?: boolean;
}

export function createWindow<Name extends string, Args extends unknown[], CloseResponseType = string | undefined>(
  name: Name,
  windowDefinition: WindowDefinition<Args, CloseResponseType>,
  options: CreateWindowOptions & { dialogOnly: true },
): ReactUIDialogOnlyWindow<Name, Args, CloseResponseType>;
export function createWindow<Name extends string, Args extends unknown[], CloseResponseType = string | undefined>(
  name: Name,
  windowDefinition: WindowDefinition<Args, CloseResponseType>,
  options?: CreateWindowOptions & { dialogOnly?: false },
): ReactUIWindow<Name, Args, CloseResponseType>;
export function createWindow<Name extends string, Args extends unknown[], CloseResponseType = string | undefined>(
  name: Name,
  windowDefinition: WindowDefinition<Args, CloseResponseType>,
  options: CreateWindowOptions = {},
): ReactUIWindow<Name, Args, CloseResponseType> {
  const { doNotPersist = false, dialogOnly = false } = options;
  const component = createComponent(name, ({ doNotPersist: propDoNotPersist, windowComponent, ...props }: WindowDefinitionProps) => (
    <WindowDefinitionRenderer {...props} name={name} doNotPersist={propDoNotPersist ?? doNotPersist} definition={windowDefinition}
      definitionId={(props as AnyObject).definitionId} managerId={(props as AnyObject).managerId} windowComponent={windowComponent} />
  )) as unknown as ReactUIWindow<Name, Args, CloseResponseType>;
  try {
    component.argsLength = getArgsLengthFromDefinitionString(windowDefinition);
  } catch {
    /* completely ignore errors here, we know they happen but we don't care at the moment.*/
  }
  Reflect.defineProperty(component, 'name', { get: () => name, enumerable: true, configurable: true });
  (component as AnyObject).definition = windowDefinition;
  if (dialogOnly) (component as AnyObject).dialogOnly = true;
  windowsDefinitionsManager.registerGlobal(name, windowDefinition, doNotPersist, dialogOnly);
  return component as ReactUIWindow<Name, Args, CloseResponseType>;
}