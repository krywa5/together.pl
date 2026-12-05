import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Notifications, notifications } from '@mantine/notifications';
import { renderWithMantine } from '../test/renderWithMantine';
import {
  showConfirmCancelMeetingToast,
  showConfirmLeaveMeetingToast,
} from './confirmLeaveToast';

describe('lib/confirmLeaveToast', () => {
  beforeEach(() => {
    notifications.clean();
  });

  it('calls onConfirm when user clicks "Tak, wypisz się"', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();

    renderWithMantine(<Notifications />);

    act(() => {
      showConfirmLeaveMeetingToast({
        meetingId: 'm-1',
        meetingTitle: 'Spacer po parku',
        onConfirm,
      });
    });

    expect(await screen.findByText(/czy na pewno chcesz się wypisać/i)).toBeInTheDocument();
    expect(screen.getByText(/spacer po parku/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /tak, wypisz się/i }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('does not call onConfirm when user clicks "Anuluj"', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();

    renderWithMantine(<Notifications />);

    act(() => {
      showConfirmLeaveMeetingToast({
        meetingId: 'm-2',
        meetingTitle: 'Kawa na mieście',
        onConfirm,
      });
    });

    expect(await screen.findByText(/czy na pewno chcesz się wypisać/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /anuluj/i }));
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('shows confirmation toast before cancelling a meeting and runs onConfirm only when confirmed', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();

    renderWithMantine(<Notifications />);

    act(() => {
      showConfirmCancelMeetingToast({
        meetingId: 'm-3',
        meetingTitle: 'Wieczorne planszówki',
        acceptedCount: 2,
        onConfirm,
      });
    });

    expect(
      await screen.findByText(/czy na pewno chcesz anulować spotkanie/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/wieczorne planszówki/i)).toBeInTheDocument();
    expect(screen.getByText(/zapisało się już 2 os\./i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /tak, anuluj spotkanie/i }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});
