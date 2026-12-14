import { friendlyStatus, messageFrom } from './errors';

describe('messageFrom', () => {
  it('reads a string message', () => {
    expect(messageFrom({ statusCode: 409, message: 'Email is already registered' }, 'x')).toBe('Email is already registered');
  });
  it('joins validation messages', () => {
    expect(messageFrom({ message: ['email must be an email', 'password is too short'] }, 'x')).toBe(
      'email must be an email. password is too short',
    );
  });
  it('falls back for anything else', () => {
    expect(messageFrom(null, 'fallback')).toBe('fallback');
    expect(messageFrom({ message: 5 }, 'fallback')).toBe('fallback');
  });
});

describe('friendlyStatus', () => {
  it('maps common statuses', () => {
    expect(friendlyStatus(401)).toMatch(/sign in/);
    expect(friendlyStatus(429)).toMatch(/wait/);
    expect(friendlyStatus(503)).toMatch(/server/);
  });
});
