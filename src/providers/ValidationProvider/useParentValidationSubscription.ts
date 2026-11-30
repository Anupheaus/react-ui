import type { Collection, Records } from '@anupheaus/common';
import type { UseCallbacks } from '../../hooks';
import type { ValidationRecord } from './ValidationModels';
import type { MutableRefObject } from 'react';
import { useContext, useLayoutEffect } from 'react';
import { ValidationContext } from './ValidationContext';

export function useParentValidationSubscription(errors: Records<ValidationRecord>, invalidSections: Collection<string>,
  highlightErrorsCallbacks: UseCallbacks<(shouldHighlight: boolean) => void>, errorsAreHighlightedRef: MutableRefObject<boolean>) {
  const parentContext = useContext(ValidationContext);

  // register from the parent any highlight error callbacks
  if (parentContext.isReal) {
    parentContext.highlightErrorsCallbacks.register(shouldHighlight => {
      if (errorsAreHighlightedRef.current === true) return;
      if (shouldHighlight) errorsAreHighlightedRef.current = true;
      highlightErrorsCallbacks.invoke(shouldHighlight);
    });
  }

  useLayoutEffect(() => {
    if (!parentContext.isReal) return;
    parentContext.errors.upsert(errors.toArray());
    parentContext.invalidSections.add(invalidSections.get());

    // save our subscriptions
    const unsubscribers = [
      // when our errors change, update the parent context
      errors.onModified((records, reason) => {
        switch (reason) {
          // upserting an existing error (e.g. a changed message) emits 'update', which must reach the parent too
          case 'add': case 'update': parentContext.errors.upsert(records); break;
          case 'remove': parentContext.errors.remove(records); break;
          case 'clear': parentContext.errors.clear(); break;
        }
      }),
      // when our invalid sections change, update the parent context
      invalidSections.onModified((sections, reason) => {
        switch (reason) {
          case 'add': parentContext.invalidSections.add(sections); break;
          case 'remove': parentContext.invalidSections.remove(sections); break;
          case 'clear': parentContext.invalidSections.clear(); break;
        }
      }),
    ];

    return () => {
      // unsubscribe from our subscriptions
      unsubscribers.forEach(unsub => unsub());
      // remove any errors and invalid sections that we have provided to the parent context
      parentContext.errors.remove(errors.ids());
      parentContext.invalidSections.remove(invalidSections.toArray());
    };
  }, [parentContext, errors, invalidSections]);

}