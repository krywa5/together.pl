import type React from 'react';
import {
  ActionIcon,
  Alert,
  Badge,
  Button,
  Group,
  Paper,
  Stack,
  Text,
  Textarea,
  Tooltip,
} from '@mantine/core';
import {
  IconAlertCircle,
  IconCheck,
  IconCrown,
  IconFlag,
  IconLock,
  IconMessageCircle,
  IconSend,
} from '@tabler/icons-react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import {
  createMeetingCommentSchema,
  type CreateMeetingCommentInput,
  type MeetingComment,
} from '@together/shared';
import { AdminBadgeIcon } from '../../components/AdminBadgeIcon';
import { UserAvatar } from '../../components/UserAvatar';

export interface MeetingCommentsSectionProps {
  comments: MeetingComment[];
  isAuthenticated: boolean;
  currentUserId?: string;
  onAddComment: (values: CreateMeetingCommentInput) => void | Promise<void>;
  onLoginClick?: () => void;
  onAuthorClick?: (userId: string) => void;
  onReportComment?: (commentId: string, authorName: string) => void;
  isSubmitting?: boolean;
  serverError?: string | null;
}

const formatCommentDatePl = (iso: string): string => {
  try {
    return new Intl.DateTimeFormat('pl-PL', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
};

export const MeetingCommentsSection: React.FC<MeetingCommentsSectionProps> = ({
  comments,
  isAuthenticated,
  currentUserId,
  onAddComment,
  onLoginClick,
  onAuthorClick,
  onReportComment,
  isSubmitting = false,
  serverError = null,
}) => {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CreateMeetingCommentInput>({
    resolver: zodResolver(createMeetingCommentSchema),
    defaultValues: {
      content: '',
    },
  });

  const handleFormSubmit = async (values: CreateMeetingCommentInput) => {
    await onAddComment(values);
    reset();
  };

  return (
    <Stack gap="md">
      <Group gap={8}>
        <IconMessageCircle size={18} color="var(--mantine-color-teal-6)" />
        <Text fw={700} size="md">
          Komentarze ({comments.length})
        </Text>
      </Group>

      {comments.length === 0 ? (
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
            Brak komentarzy. Masz pytanie o miejsce zbiórki lub szczegóły? Napisz pierwszy komentarz!
          </Text>
        </Paper>
      ) : (
        <Stack gap="sm">
          {comments.map((comment) => (
            <Paper key={comment.id} withBorder p={{ base: 'sm', sm: 'md' }} radius="md">
              <Stack gap={6}>
                <Group justify="space-between" align="center" wrap="wrap" gap="xs">
                  <Group gap="xs" wrap="wrap">
                    <UserAvatar
                      name={comment.authorName}
                      avatarUrl={comment.authorAvatarUrl}
                      size="sm"
                      color={
                        comment.authorRole === 'CREATOR'
                          ? 'grape'
                          : comment.authorRole === 'PARTICIPANT'
                            ? 'teal'
                            : 'gray'
                      }
                    />

                    <Text
                      fw={600}
                      size="sm"
                      style={{ cursor: onAuthorClick ? 'pointer' : undefined }}
                      onClick={() => onAuthorClick?.(comment.authorId)}
                    >
                      {comment.authorName}
                    </Text>

                    {comment.authorIsAdmin && <AdminBadgeIcon size={14} />}

                    {comment.authorRole === 'CREATOR' && (
                      <Badge
                        color="grape"
                        variant="light"
                        size="sm"
                        leftSection={<IconCrown size={12} />}
                      >
                        założyciel
                      </Badge>
                    )}

                    {comment.authorRole === 'PARTICIPANT' && (
                      <Badge
                        color="teal"
                        variant="light"
                        size="sm"
                        leftSection={<IconCheck size={12} />}
                      >
                        bierze udział
                      </Badge>
                    )}
                  </Group>

                  <Group gap={6} wrap="nowrap">
                    <Text size="xs" c="dimmed">
                      {formatCommentDatePl(comment.createdAt)}
                    </Text>
                    {isAuthenticated && onReportComment && comment.authorId !== currentUserId && (
                      <Tooltip label="Zgłoś komentarz">
                        <ActionIcon
                          variant="subtle"
                          color="gray"
                          size="sm"
                          aria-label="Zgłoś komentarz"
                          onClick={() => onReportComment(comment.id, comment.authorName)}
                        >
                          <IconFlag size={14} />
                        </ActionIcon>
                      </Tooltip>
                    )}
                  </Group>
                </Group>

                <Text size="sm" style={{ whiteSpace: 'pre-wrap' }}>
                  {comment.content}
                </Text>
              </Stack>
            </Paper>
          ))}
        </Stack>
      )}

      {isAuthenticated ? (
        <form onSubmit={handleSubmit(handleFormSubmit)} noValidate>
          <Stack gap="xs">
            {serverError && (
              <Alert color="red" icon={<IconAlertCircle size={16} />} variant="light">
                {serverError}
              </Alert>
            )}

            <Textarea
              label="Dodaj komentarz"
              placeholder="Napisz wiadomość do organizatora i innych osób..."
              minRows={2}
              autosize
              error={errors.content?.message}
              {...register('content')}
            />

            <Group justify="flex-end">
              <Button
                type="submit"
                color="teal"
                size="sm"
                loading={isSubmitting}
                leftSection={<IconSend size={15} />}
              >
                Dodaj komentarz
              </Button>
            </Group>
          </Stack>
        </form>
      ) : (
        <Alert color="gray" variant="light" icon={<IconLock size={16} />}>
          <Group justify="space-between" align="center" wrap="wrap" gap="xs">
            <Text size="sm">Zaloguj się, aby dodać komentarz pod tym spotkaniem.</Text>
            {onLoginClick && (
              <Button size="xs" color="teal" onClick={onLoginClick}>
                Zaloguj się
              </Button>
            )}
          </Group>
        </Alert>
      )}
    </Stack>
  );
};
