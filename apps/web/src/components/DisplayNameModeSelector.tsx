import type React from 'react';
import { Badge, Box, Group, Paper, Radio, Stack, Text } from '@mantine/core';
import {
  formatUserDisplayName,
  type DisplayNameMode,
} from '@together/shared';

export interface DisplayNameModeSelectorProps {
  firstName: string;
  lastName: string;
  nickname: string;
  value: DisplayNameMode;
  onChange: (value: DisplayNameMode) => void;
  error?: string;
}

export const DisplayNameModeSelector: React.FC<DisplayNameModeSelectorProps> = ({
  firstName,
  lastName,
  nickname,
  value,
  onChange,
  error,
}) => {
  const trimmedFirst = firstName.trim() || 'Krystian';
  const trimmedLast = lastName.trim() || 'Kowalski';
  const trimmedNick = nickname.trim();
  const hasNickname = trimmedNick.length > 0;
  const previewNick = trimmedNick || 'Krisu';

  const livePreview = formatUserDisplayName({
    firstName: trimmedFirst,
    lastName: trimmedLast,
    nickname: hasNickname ? trimmedNick : null,
    displayNameMode: hasNickname ? value : value === 'FIRST_NAME' ? 'FIRST_NAME' : 'FULL_NAME',
  });

  return (
    <Paper
      withBorder
      p="md"
      radius="md"
      style={{
        backgroundColor: hasNickname
          ? undefined
          : 'light-dark(var(--mantine-color-gray-0), var(--mantine-color-dark-7))',
      }}
    >
      <Stack gap="sm">
        <Group justify="space-between" align="center" wrap="wrap">
          <Box>
            <Text size="sm" fw={600}>
              Jak mamy wyświetlać Twoją nazwę?
            </Text>
            <Text size="xs" c="dimmed">
              {hasNickname
                ? 'Wybierz, jak Twoja nazwa będzie widoczna przy spotkaniach i w komentarzach.'
                : 'Podaj pseudonim, aby odblokować wybór sposobu wyświetlania nazwy.'}
            </Text>
          </Box>
          <Badge color="teal" variant="light" size="md">
            Podgląd: {livePreview}
          </Badge>
        </Group>

        <Radio.Group
          name="displayNameMode"
          value={value}
          onChange={(val) => onChange(val as DisplayNameMode)}
          error={error}
        >
          <Stack gap="xs">
            <Radio
              value="FIRST_NAME"
              color="teal"
              disabled={!hasNickname}
              label={`Pokaż tylko imię (${trimmedFirst})`}
            />
            <Radio
              value="FULL_NAME"
              color="teal"
              disabled={!hasNickname}
              label={`Pokaż imię i nazwisko (${trimmedFirst} ${trimmedLast})`}
            />
            <Radio
              value="NICKNAME"
              color="teal"
              disabled={!hasNickname}
              label={`Pokaż tylko pseudonim (${previewNick})`}
            />
            <Radio
              value="FIRST_NAME_AND_NICKNAME"
              color="teal"
              disabled={!hasNickname}
              label={`Pokaż tylko imię i pseudonim (${trimmedFirst} (${previewNick}))`}
            />
          </Stack>
        </Radio.Group>
      </Stack>
    </Paper>
  );
};
