import { Button, Group, Stack, Text } from '@mantine/core';
import { notifications } from '@mantine/notifications';

export interface ConfirmLeaveToastOptions {
  meetingId: string;
  meetingTitle?: string;
  onConfirm: () => void | Promise<void>;
}

/**
 * Displays an interactive confirmation toast asking whether the user really wants
 * to leave a meeting before executing the leave mutation.
 */
export function showConfirmLeaveMeetingToast({
  meetingId,
  meetingTitle,
  onConfirm,
}: ConfirmLeaveToastOptions): void {
  const toastId = `confirm-leave-${meetingId}`;
  notifications.hide(toastId);

  notifications.show({
    id: toastId,
    color: 'orange',
    autoClose: false,
    withCloseButton: true,
    title: 'Czy na pewno chcesz się wypisać?',
    message: (
      <Stack gap="xs" mt={4}>
        <Text size="xs">
          {meetingTitle
            ? `Potwierdź rezygnację ze spotkania „${meetingTitle}”. Organizator otrzyma powiadomienie e-mail.`
            : 'Potwierdź rezygnację z tego spotkania. Organizator otrzyma powiadomienie e-mail.'}
        </Text>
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
            Tak, wypisz się
          </Button>
        </Group>
      </Stack>
    ),
  });
}
