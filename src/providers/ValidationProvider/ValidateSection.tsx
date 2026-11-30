import type { ReactNode } from 'react';
import { useLayoutEffect, useMemo, useRef } from 'react';
import { createComponent } from '../../components/Component';
import type { ValidationContextProps } from './ValidationContext';
import { ValidationContext } from './ValidationContext';
import type { ValidationRecord } from './ValidationModels';
import type { Collection } from '@anupheaus/common';
import { Records } from '@anupheaus/common';
import type { UseCallbacks } from '../../hooks';
import { useId } from '../../hooks';

export interface ValidateSectionProps {
  id?: string;
  children: ReactNode;
}

interface Props extends ValidateSectionProps {
  errors: Records<ValidationRecord>;
  invalidSections: Collection<string>;
  highlightErrorsCallbacks: UseCallbacks<(shouldHighlight: boolean) => void>;
}

export const ValidateSection = createComponent('ValidateSection', ({
  id: providedId,
  errors: hookErrors,
  invalidSections,
  highlightErrorsCallbacks,
  children,
}: Props) => {
  // Always call useId so the hook order does not depend on whether an id was provided.
  const generatedId = useId();
  const id = providedId ?? generatedId;
  const errors = useRef(new Records<ValidationRecord>()).current;

  useLayoutEffect(() => {
    if (errors.length > 0) {
      hookErrors.upsert(errors.toArray());
      invalidSections.add(id);
    }
    // listen on errors
    const unsubscribe = errors.onModified((records, reason) => {
      switch (reason) {
        // upserting an existing error (e.g. a changed message) emits 'update', which must reach the owner too
        case 'add': case 'update': hookErrors.upsert(records); break;
        case 'remove': hookErrors.remove(records); break;
        case 'clear': hookErrors.clear(); break;
      }
      if (errors.length > 0) {
        invalidSections.add(id);
      } else {
        invalidSections.remove(id);
      }
    });
    return () => {
      unsubscribe();
      // Withdraw what this section contributed here rather than in a later effect: when the section unmounts with its
      // fields, React runs this cleanup before the fields' cleanups, so the fields' errors are still in `errors`. Once
      // unsubscribed, the fields removing them would no longer reach the owner and they would be left behind.
      hookErrors.remove(errors.ids());
      invalidSections.remove(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- subscribe once on mount; the records, collection and id are fixed for this section
  }, []);

  const context = useMemo<ValidationContextProps>(() => ({
    isReal: true,
    id,
    errors,
    invalidSections,
    highlightErrorsCallbacks,
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the other members are stable for the owning useValidation's lifetime
  }), [id]);

  return (
    <ValidationContext.Provider value={context}>
      {children}
    </ValidationContext.Provider>
  );
});