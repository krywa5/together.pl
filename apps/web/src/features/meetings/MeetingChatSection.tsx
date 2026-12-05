import type React from 'react';
import { useState } from 'react';
import {
  Alert,
  Badge,
  Button,
  Group,
  Loader,
  Paper,
  Stack,
  Text,
  TextInput,
} from '@mantine/core';
import {
  IconAlertCircle,
  IconCrown,
  IconLock,
  IconMessages,
  IconSend,
} from '@tabler/icons-react';
import type { MeetingChatMessage } from '@together/shared';
import { AdminBadgeIcon } from '../../components/AdminBadgeIcon';
import { UserAvatar } from '../../components/UserAvatar';

export interface MeetingChatSectionProps {
  messages: MeetingChatMessage[];
  currentUserId: string;
  isLoading?: boolean;
  isSending?: boolean;
  serverError?: string | null;
  onSendMessage: (content: string) => void | Promise<void>;
  onAuthorClick?: (userId: string) => void;
}

const formatChatTimePl = (iso: string): string => {
  try {
    return new Intl.DateTimeFormat('pl-PL', {
      hour: '2-digit',
      minute: '2-digit',
      day: 'numeric',
      month: 'short',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
};

export const MeetingChatSection: React.FC<MeetingChatSectionProps> = ({
  messages,
  currentUserId,
  isLoading = false,
  isSending = false,
  serverError = null,
  onSendMessage,
  onAuthorClick,
}) => {
  const [content, setContent] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = content.trim();
    if (!trimmed) return;
    await onSendMessage(trimmed);
    setContent('');
  };

  return (
    <Stack gap="md">
      <Group justify="space-between" align="center" wrap="wrap">
        <Group gap={8}>
          <IconMessages size={18} color="var(--mantine-color-teal-6)" />
          <Text fw={700} size="md">
            Czat uczestników ({messages.length})
          </Text>
        </Group>
        <Badge size="sm" variant="light" color="teal" leftSection={<IconLock size={12} />}>
          Tylko dla zapisanych · odświeżany co 10 s
        </Badge>
      </Group>

      {isLoading ? (
        <Group justify="center" py="md">
          <Loader size="sm" color="teal" />
        </Group>
      ) : messages.length === 0 ? (
        <Paper
          withBorder
          p="md"
          radius="md"
          style={{
            backgroundColor:
              'light-dark(var(--mantine-color-gray-0), var(--mantine-color-dark-7))',
          }}
        >
          <Text size="sm" c="dimmed">
            Brak wiadomości na czacie. Możesz tu ustalić dokładny punkt zbiórki, ubiór albo numer
            stolika — widzą to wyłącznie uczestnicy spotkania.
          </Text>
        </Paper>
      ) : (
        <Stack gap="xs" style={{ maxHeight: 340, overflowY: 'auto' }}>
          {messages.map((msg) => {
            const isMine = msg.authorId === currentUserId;
            return (
              <Paper
                key={msg.id}
                withBorder
                p="sm"
                radius="md"
                style={{
                  backgroundColor: isMine
                    ? 'light-dark(var(--mantine-color-teal-0), rgba(18, 184, 134, 0.14))'
                    : undefined,
                }}
              >
                <Stack gap={4}>
                  <Group justify="space-between" align="center" wrap="wrap" gap="xs">
                    <Group gap="xs" wrap="wrap">
                      <UserAvatar
                        name={msg.authorName}
                        avatarUrl={msg.authorAvatarUrl}
                        size="xs"
                        color={msg.isCreator ? 'grape' : 'teal'}
                      />
                      <Text
                        fw={600}
                        size="sm"
                        style={{ cursor: onAuthorClick ? 'pointer' : undefined }}
                        onClick={() => onAuthorClick?.(msg.authorId)}
                      >
                        {msg.authorName}
                      </Text>
                      {msg.authorIsAdmin && <AdminBadgeIcon size={14} />}
                      {msg.isCreator && (
                        <Badge
                          color="grape"
                          variant="light"
                          size="xs"
                          leftSection={<IconCrown size={10} />}
                        >
                          organizator
                        </Badge>
                      )}
                    </Group>
                    <Text size="xs" c="dimmed">
                      {formatChatTimePl(msg.createdAt)}
                    </Text>
                  </Group>
                  <Text size="sm" style={{ whiteSpace: 'pre-wrap' }}>
                    {msg.content}
                  </Text>
                </Stack>
              </Paper>
            );
          })}
        </Stack>
      )}

      {serverError && (
        <Alert color="red" icon={<IconAlertCircle size={16} />} variant="light">
          {serverError}
        </Alert>
      )}

      <form onSubmit={(e) => void handleSubmit(e)}>
        <Group align="flex-end" gap="xs" wrap="nowrap">
          <TextInput
            style={{ flex: 1, minWidth: 0 }}
            placeholder="Napisz do uczestników..."
            value={content}
            maxLength={1000}
            onChange={(e) => setContent(e.currentTarget.value)}
            disabled={isSending}
          />
          <Button
            type="submit"
            color="teal"
            px={{ base: 'sm', sm: 'md' }}
            loading={isSending}
            disabled={!content.trim()}
            leftSection={<IconSend size={15} />}
          >
            Wyślij
          </Button>
        </Group>
      </form>
    </Stack>
  );
};
