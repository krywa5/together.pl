import { describe, it, expect, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithMantine } from '../../test/renderWithMantine';
import { RegisterForm } from './RegisterForm';

describe('RegisterForm', () => {
  it('requires firstName & lastName and unlocks display name radio buttons when nickname is typed', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();

    renderWithMantine(<RegisterForm onSubmit={onSubmit} />);

    for (const radio of screen.getAllByRole('radio')) {
      expect(radio).toBeDisabled();
    }

    await user.type(screen.getByLabelText(/^imię/i), 'Krystian');
    await user.type(screen.getByLabelText(/^nazwisko/i), 'Kowalski');
    await user.type(screen.getByLabelText(/^pseudonim/i), 'Krisu');

    for (const radio of screen.getAllByRole('radio')) {
      expect(radio).not.toBeDisabled();
    }

    await user.click(screen.getByLabelText(/pokaż tylko imię i pseudonim/i));
    await user.type(screen.getByLabelText(/adres e-mail/i), 'krystian@together.pl');
    await user.type(screen.getByLabelText(/^hasło/i), 'Password123!');
    await user.click(screen.getByRole('button', { name: /załóż konto/i }));

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[0]?.[0]).toEqual({
      firstName: 'Krystian',
      lastName: 'Kowalski',
      nickname: 'Krisu',
      displayNameMode: 'FIRST_NAME_AND_NICKNAME',
      email: 'krystian@together.pl',
      password: 'Password123!',
    });
  });
});
