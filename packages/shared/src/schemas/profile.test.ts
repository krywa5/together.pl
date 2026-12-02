import { describe, it, expect } from 'vitest';
import {
  formatUserDisplayName,
  updateProfileSchema,
} from './profile.js';
import { registerSchema } from './auth.js';

describe('schemas/profile displayName formatting & validation', () => {
  it('formats all 4 display name modes correctly including "Krystian (Krisu)"', () => {
    const base = {
      firstName: 'Krystian',
      lastName: 'Kowalski',
      nickname: 'Krisu',
    };

    expect(formatUserDisplayName({ ...base, displayNameMode: 'FIRST_NAME' })).toBe('Krystian');
    expect(formatUserDisplayName({ ...base, displayNameMode: 'FULL_NAME' })).toBe(
      'Krystian Kowalski',
    );
    expect(formatUserDisplayName({ ...base, displayNameMode: 'NICKNAME' })).toBe('Krisu');
    expect(
      formatUserDisplayName({ ...base, displayNameMode: 'FIRST_NAME_AND_NICKNAME' }),
    ).toBe('Krystian (Krisu)');
  });

  it('falls back to firstName when nickname is absent', () => {
    expect(
      formatUserDisplayName({
        firstName: 'Krystian',
        lastName: 'Kowalski',
        nickname: null,
        displayNameMode: 'FIRST_NAME_AND_NICKNAME',
      }),
    ).toBe('Krystian');
  });

  it('rejects nickname-based display modes when nickname is not provided', () => {
    const res = updateProfileSchema.safeParse({
      firstName: 'Krystian',
      lastName: 'Kowalski',
      nickname: '',
      displayNameMode: 'FIRST_NAME_AND_NICKNAME',
    });
    expect(res.success).toBe(false);

    const regRes = registerSchema.safeParse({
      email: 'krystian@together.pl',
      password: 'Password123!',
      firstName: 'Krystian',
      lastName: 'Kowalski',
      nickname: '',
      displayNameMode: 'NICKNAME',
    });
    expect(regRes.success).toBe(false);
  });

  it('accepts registration with firstName and lastName without nickname', () => {
    const res = registerSchema.safeParse({
      email: 'krystian@together.pl',
      password: 'Password123!',
      firstName: 'Krystian',
      lastName: 'Kowalski',
      nickname: '',
      displayNameMode: 'FULL_NAME',
    });
    expect(res.success).toBe(true);
    if (res.success) {
      expect(res.data.nickname).toBeNull();
    }
  });
});
