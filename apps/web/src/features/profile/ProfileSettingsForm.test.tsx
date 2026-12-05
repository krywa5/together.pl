import { describe, it, expect, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithMantine } from '../../test/renderWithMantine';
import { ProfileSettingsForm } from './ProfileSettingsForm';

describe('ProfileSettingsForm', () => {
  it('renders immutable email, unlocks radio buttons after entering nickname, and previews "Krystian (Krisu)"', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();

    renderWithMantine(
      <ProfileSettingsForm
        email="krystian@together.pl"
        initialValues={{
          firstName: 'Krystian',
          lastName: 'Kowalski',
          nickname: null,
          displayNameMode: 'FULL_NAME',
        }}
        onSubmit={onSubmit}
      />,
    );

    const emailInput = screen.getByLabelText(/adres e-mail/i);
    expect(emailInput).toBeDisabled();
    expect(emailInput).toHaveValue('krystian@together.pl');

    // Without nickname, all 4 radio options are disabled
    const radiosBefore = screen.getAllByRole('radio');
    expect(radiosBefore).toHaveLength(4);
    for (const radio of radiosBefore) {
      expect(radio).toBeDisabled();
    }

    // Typing a nickname unlocks all 4 radio options
    await user.type(screen.getByLabelText(/^pseudonim/i), 'Krisu');
    const radiosAfter = screen.getAllByRole('radio');
    for (const radio of radiosAfter) {
      expect(radio).not.toBeDisabled();
    }

    // Select option 4: Pokaż tylko imię i pseudonim
    await user.click(screen.getByLabelText(/pokaż tylko imię i pseudonim/i));
    expect(screen.getByText(/podgląd: krystian \(krisu\)/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /zapisz dane użytkownika/i }));

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[0]?.[0]).toEqual({
      firstName: 'Krystian',
      lastName: 'Kowalski',
      nickname: 'Krisu',
      displayNameMode: 'FIRST_NAME_AND_NICKNAME',
      bio: '',
      interests: [],
      age: null,
    });
  });
});
