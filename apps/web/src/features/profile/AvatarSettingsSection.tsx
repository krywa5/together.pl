import type React from 'react';
import { useRef, useState } from 'react';
import { Alert, Button, FileButton, Group, Stack, Text } from '@mantine/core';
import { IconAlertCircle, IconTrash, IconUpload } from '@tabler/icons-react';
import {
  AVATAR_ALLOWED_MIME_TYPES,
  AVATAR_MAX_SOURCE_FILE_BYTES,
} from '@together/shared';
import { UserAvatar } from '../../components/UserAvatar';
import { resizeImageToAvatarDataUrl } from '../../lib/image';

export interface AvatarSettingsSectionProps {
  displayName: string;
  email: string;
  avatarUrl: string | null;
  onUpload: (dataUrl: string) => void | Promise<void>;
  onDelete: () => void | Promise<void>;
  isUploading?: boolean;
  isDeleting?: boolean;
  serverError?: string | null;
}

export const AvatarSettingsSection: React.FC<AvatarSettingsSectionProps> = ({
  displayName,
  email,
  avatarUrl,
  onUpload,
  onDelete,
  isUploading = false,
  isDeleting = false,
  serverError = null,
}) => {
  const [localError, setLocalError] = useState<string | null>(null);
  const resetRef = useRef<() => void>(null);

  const handleFileSelect = async (file: File | null) => {
    if (!file) return;
    setLocalError(null);

    if (
      !AVATAR_ALLOWED_MIME_TYPES.includes(
        file.type as (typeof AVATAR_ALLOWED_MIME_TYPES)[number],
      )
    ) {
      setLocalError('Obsługiwane formaty awatara to PNG, JPEG lub WebP.');
      resetRef.current?.();
      return;
    }

    if (file.size > AVATAR_MAX_SOURCE_FILE_BYTES) {
      setLocalError('Wybrany plik jest zbyt duży (maksymalnie 10 MB).');
      resetRef.current?.();
      return;
    }

    try {
      const dataUrl = await resizeImageToAvatarDataUrl(file);
      await onUpload(dataUrl);
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : 'Nie udało się przetworzyć obrazu.',
      );
    } finally {
      resetRef.current?.();
    }
  };

  const errorMessage = localError ?? serverError;

  return (
    <Stack gap="md">
      {errorMessage && (
        <Alert color="red" icon={<IconAlertCircle size={16} />} variant="light">
          {errorMessage}
        </Alert>
      )}

      <Group gap="lg" align="center" wrap="wrap">
        <UserAvatar
          name={displayName}
          avatarUrl={avatarUrl}
          size={84}
          color="teal"
        />

        <Stack gap={4} style={{ flex: 1, minWidth: 200 }}>
          <Text fw={700} size="lg">
            {displayName}
          </Text>
          <Text size="sm" c="dimmed">
            {email}
          </Text>
          <Text size="xs" c="dimmed">
            Dozwolone formaty: PNG, JPEG, WebP. Obraz zostanie automatycznie przycięty do kwadratu.
          </Text>

          <Group gap="xs" mt="xs">
            <FileButton
              resetRef={resetRef}
              onChange={(file) => void handleFileSelect(file)}
              accept={AVATAR_ALLOWED_MIME_TYPES.join(',')}
            >
              {(props) => (
                <Button
                  {...props}
                  size="xs"
                  color="teal"
                  variant="light"
                  loading={isUploading}
                  disabled={isDeleting}
                  leftSection={<IconUpload size={14} />}
                >
                  {avatarUrl ? 'Zmień awatar' : 'Wgraj awatar'}
                </Button>
              )}
            </FileButton>

            {avatarUrl && (
              <Button
                size="xs"
                color="red"
                variant="subtle"
                loading={isDeleting}
                disabled={isUploading}
                leftSection={<IconTrash size={14} />}
                onClick={() => void onDelete()}
              >
                Usuń awatar
              </Button>
            )}
          </Group>
        </Stack>
      </Group>
    </Stack>
  );
};
