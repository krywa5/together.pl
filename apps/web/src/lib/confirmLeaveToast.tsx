import { Button, Group, Stack, Text } from '@mantine/core';
import { notifications } from '@mantine/notifications';

export interface ConfirmLeaveToastOptions {
  meetingId: string;
  meetingTitle?: string;
  onConfirm: () => void | Promise<void>;
}

export interface ConfirmCancelToastOptions {
  meetingId: string;
  meetingTitle?: string;
  acceptedCount?: number;
  onConfirm: () => void | Promise<void>;
}

const showActionConfirmToast = (params: {
  toastId: string;
  color: string;
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: () => void | Promise<void>;
}): void => {
  const { toastId, color, title, description, confirmLabel, onConfirm } = params;
  notifications.hide(toastId);

  notifications.show({
    id: toastId,
    color,
    autoClose: false,
    withCloseButton: true,
    title,
    message: (
      <Stack gap="xs" mt={4}>
        <Text size="xs">{description}</Text>
        <Group gap="xs" justify="flex-end">
          <Button
            size="compact-xs"
            variant="subtle"
            color="gray"
            onClick={() => notifications.hide(toastId)}
          >
            Anuluj
          </Button>
          <Button
            size="compact-xs"
            color="red"
            onClick={() => {
              notifications.hide(toastId);
              void onConfirm();
            }}
          >
            {confirmLabel}
          </Button>
        </Group>
      </Stack>
    ),
  });
};

/**
 * Displays an interactive confirmation toast asking whether the user really wants
 * to leave a meeting before executing the leave mutation.
 */
export const showConfirmLeaveMeetingToast = ({
  meetingId,
  meetingTitle,
  onConfirm,
}: ConfirmLeaveToastOptions): void => {
  showActionConfirmToast({
    toastId: `confirm-leave-${meetingId}`,
    color: 'orange',
    title: 'Czy na pewno chcesz się wypisać?',
    description: meetingTitle
      ? `Potwierdź rezygnację ze spotkania „${meetingTitle}”. Organizator otrzyma powiadomienie e-mail.`
      : 'Potwierdź rezygnację z tego spotkania. Organizator otrzyma powiadomienie e-mail.',
    confirmLabel: 'Tak, wypisz się',
    onConfirm,
  });
};

/**
 * Displays an interactive confirmation toast asking whether the organizer really wants
 * to cancel the entire meeting.
 */
export const showConfirmCancelMeetingToast = ({
  meetingId,
  meetingTitle,
  acceptedCount = 0,
  onConfirm,
}: ConfirmCancelToastOptions): void => {
  const participantsInfo =
    acceptedCount > 0
      ? ` Do spotkania zapisało się już ${acceptedCount} os. — otrzymają powiadomienie e-mail.`
      : '';

  showActionConfirmToast({
    toastId: `confirm-cancel-${meetingId}`,
    color: 'red',
    title: 'Czy na pewno chcesz anulować spotkanie?',
    description: meetingTitle
      ? `Spotkanie „${meetingTitle}” zostanie trwale zdjęte z mapy.${participantsInfo} Tej operacji nie można cofnąć.`
      : `Spotkanie zostanie trwale zdjęte z mapy.${participantsInfo} Tej operacji nie można cofnąć.`,
    confirmLabel: 'Tak, anuluj spotkanie',
    onConfirm,
  });
};

/**
 * Displays an interactive confirmation toast asking whether the administrator really wants
 * to permanently delete a meeting from the database (hard delete).
 */
export const showConfirmHardDeleteMeetingToast = ({
  meetingId,
  meetingTitle,
  acceptedCount = 0,
  onConfirm,
}: ConfirmCancelToastOptions): void => {
  const participantsInfo =
    acceptedCount > 0
      ? ` Zapisani uczestnicy (${acceptedCount} os.) otrzymają powiadomienie e-mail.`
      : '';

  showActionConfirmToast({
    toastId: `confirm-hard-delete-${meetingId}`,
    color: 'red',
    title: 'Trwale usunąć spotkanie z bazy?',
    description: meetingTitle
      ? `Spotkanie „${meetingTitle}” wraz ze wszystkimi komentarzami i czatem zostanie całkowicie skasowane z bazy D1.${participantsInfo} Tej operacji nie można cofnąć!`
      : `Spotkanie wraz ze wszystkimi powiązanymi danymi zostanie całkowicie skasowane z bazy D1.${participantsInfo} Tej operacji nie można cofnąć!`,
    confirmLabel: 'Tak, usuń trwale',
    onConfirm,
  });
};
