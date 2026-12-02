import { describe, it, expect, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithMantine } from '../../test/renderWithMantine';
import { ChangePasswordForm } from './ChangePasswordForm';

describe('ChangePasswordForm', () => {
  it('validates matching passwords and submits valid password change', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockResolvedValue(undefined);

    renderWithMantine(<ChangePasswordForm onSubmit={onSubmit} />);

    await user.type(screen.getByLabelText(/obecne hasło/i), 'OldPass123!');
    await user.type(screen.getByLabelText(/^nowe hasło/i), 'NewPass456!');
    await user.type(screen.getByLabelText(/powtórz nowe hasło/i), 'DifferentPass!');
    await user.click(screen.getByRole('button', { name: /zmień hasło/i }));

    expect(await screen.findByText(/hasła nie są identyczne/i)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();

    const confirmInput = screen.getByLabelText(/powtórz nowe hasło/i);
    await user.clear(confirmInput);
    await user.type(confirmInput, 'NewPass456!');
    await user.click(screen.getByRole('button', { name: /zmień hasło/i }));

    expect(onSubmit).toHaveBeenCalledWith({
      currentPassword: 'OldPass123!',
      newPassword: 'NewPass456!',
      confirmPassword: 'NewPass456!',
    });
  });
});
