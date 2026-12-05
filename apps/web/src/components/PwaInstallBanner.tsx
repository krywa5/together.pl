import type React from 'react';
import { useState } from 'react';
import {
  ActionIcon,
  Button,
  Group,
  Modal,
  Paper,
  Stack,
  Text,
  ThemeIcon,
} from '@mantine/core';
import {
  IconDeviceMobile,
  IconDownload,
  IconPlus,
  IconShare2,
  IconX,
} from '@tabler/icons-react';
import { notifications } from '@mantine/notifications';
import { usePwaInstall } from '../lib/pwa';

export const PwaInstallBanner: React.FC = () => {
  const {
    canInstallNative,
    isIosInstallHint,
    isBannerDismissed,
    promptInstall,
    dismissBanner,
  } = usePwaInstall();
  const [iosModalOpen, setIosModalOpen] = useState(false);

  if (isBannerDismissed || (!canInstallNative && !isIosInstallHint)) {
    return null;
  }

  const handleInstallClick = async () => {
    if (canInstallNative) {
      const result = await promptInstall();
      if (result === 'accepted') {
        notifications.show({
          title: 'Zainstalowano together.pl!',
          message: 'Aplikacja pojawi się na ekranie głównym Twojego urządzenia.',
          color: 'teal',
        });
      }
      return;
    }
    setIosModalOpen(true);
  };

  return (
    <>
      <Paper
        withBorder
        radius="md"
        p="xs"
        mb="sm"
        bg="light-dark(var(--mantine-color-teal-0), rgba(18, 184, 134, 0.12))"
        style={{
          borderColor: 'light-dark(var(--mantine-color-teal-2), var(--mantine-color-teal-8))',
        }}
      >
        <Group justify="space-between" align="center" wrap="nowrap" gap="xs">
          <Group gap="xs" wrap="nowrap" style={{ minWidth: 0 }}>
            <ThemeIcon color="teal" variant="filled" size="md" radius="md" style={{ flexShrink: 0 }}>
              <IconDeviceMobile size={16} />
            </ThemeIcon>
            <div style={{ minWidth: 0 }}>
              <Text size="xs" fw={700} lh={1.3}>
                Zainstaluj together.pl na telefonie
              </Text>
              <Text size="xs" c="dimmed" lh={1.3} lineClamp={1}>
                Pełny ekran, szybki dostęp i powiadomienia Push.
              </Text>
            </div>
          </Group>

          <Group gap={6} wrap="nowrap" style={{ flexShrink: 0 }}>
            <Button
              size="compact-xs"
              color="teal"
              leftSection={<IconDownload size={13} />}
              onClick={() => void handleInstallClick()}
            >
              {canInstallNative ? 'Zainstaluj' : 'Jak dodać?'}
            </Button>
            <ActionIcon
              variant="subtle"
              color="gray"
              size="sm"
              aria-label="Zamknij baner instalacji"
              onClick={dismissBanner}
            >
              <IconX size={14} />
            </ActionIcon>
          </Group>
        </Group>
      </Paper>

      <Modal
        opened={iosModalOpen}
        onClose={() => setIosModalOpen(false)}
        title="Dodaj together.pl na ekran główny (iPhone / iPad)"
        centered
      >
        <Stack gap="sm">
          <Text size="sm" c="dimmed">
            W Safari na iOS zainstalujesz aplikację w 3 krótkich krokach — dzięki temu będzie
            działać na pełnym ekranie i obsłuży powiadomienia Push:
          </Text>
          <Paper withBorder p="sm" radius="md">
            <Stack gap="xs">
              <Group gap="xs" align="flex-start" wrap="nowrap">
                <ThemeIcon size="sm" color="teal" variant="light" radius="xl">
                  <IconShare2 size={13} />
                </ThemeIcon>
                <Text size="sm">
                  1. Stuknij ikonę <strong>Udostępnij</strong> na dolnym pasku Safari.
                </Text>
              </Group>
              <Group gap="xs" align="flex-start" wrap="nowrap">
                <ThemeIcon size="sm" color="teal" variant="light" radius="xl">
                  <IconPlus size={13} />
                </ThemeIcon>
                <Text size="sm">
                  2. Przewiń listę i wybierz <strong>„Do ekranu początkowego”</strong>.
                </Text>
              </Group>
              <Group gap="xs" align="flex-start" wrap="nowrap">
                <ThemeIcon size="sm" color="teal" variant="light" radius="xl">
                  <IconDeviceMobile size={13} />
                </ThemeIcon>
                <Text size="sm">
                  3. Stuknij <strong>Dodaj</strong>, a następnie otwórz together.pl z pulpitu.
                </Text>
              </Group>
            </Stack>
          </Paper>
          <Button color="teal" fullWidth onClick={() => setIosModalOpen(false)}>
            Rozumiem
          </Button>
        </Stack>
      </Modal>
    </>
  );
};
