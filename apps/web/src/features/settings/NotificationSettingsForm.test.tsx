import { describe, it, expect, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithMantine } from '../../test/renderWithMantine';
import { NotificationSettingsForm } from './NotificationSettingsForm';

describe('NotificationSettingsForm', () => {
  it('toggles notifications switch and submits updated settings', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();

    renderWithMantine(
      <NotificationSettingsForm
        initialValues={{
          notificationsEnabled: true,
          commentNotificationsEnabled: true,
          notificationRadiusKm: 15,
          notificationCategories: [],
          homeLat: 52.2297,
          homeLng: 21.0122,
          homeLocationLabel: 'Warszawa',
        }}
        onSubmit={onSubmit}
        renderMap={() => <div data-testid="mock-map" />}
      />,
    );

    const toggle = screen.getByRole('switch', { name: /nowych spotkaniach w okolicy/i });
    expect(toggle).toBeChecked();

    await user.click(toggle);
    expect(toggle).not.toBeChecked();

    await user.click(screen.getByRole('button', { name: /zapisz ustawienia/i }));

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[0]?.[0]).toMatchObject({
      notificationsEnabled: false,
      notificationRadiusKm: 15,
      homeLat: 52.2297,
      homeLng: 21.0122,
      homeLocationLabel: 'Warszawa',
    });
  });
});
