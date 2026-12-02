/**
 * What a button's `onClick`/`onSelect` promise can resolve to when resolving does not mean success. A handler that shows
 * its own error resolves `failed` instead of rejecting; one that did nothing (a confirmation was declined) resolves `none`.
 */
export const ButtonOutcome = {
  /** Flash as failed, without a rejection for anyone else to handle. */
  failed: Symbol('button-outcome-failed'),
  /** Do not flash at all. */
  none: Symbol('button-outcome-none'),
} as const;
