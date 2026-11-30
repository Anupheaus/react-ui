import { renderHook } from '@testing-library/react';
import { useContext } from 'react';
import { EmailContext } from './EmailContext';

describe('EmailContext default value', () => {
  it('is not provided, and sending through it explains that an EmailProvider is needed', () => {
    const { result } = renderHook(() => useContext(EmailContext));

    expect(result.current.isProvided).toBe(false);
    expect(() => result.current.send({ to: 'someone@example.com', subject: 'Hello', html: '<p>Hi</p>', props: [] }))
      .toThrow('useEmail must be used within an <EmailProvider>');
  });
});
