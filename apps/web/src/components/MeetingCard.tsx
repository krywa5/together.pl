import type React from 'react';
import { Badge, Button, Card, Group, Stack, Text, Tooltip } from '@mantine/core';
import {
  IconCalendarEvent,
  IconCheck,
  IconClock,
  IconEdit,
  IconFlame,
  IconHistory,
  IconLogout2,
  IconMapPin,
  IconUsers,
  IconX,
} from '@tabler/icons-react';
import {
  formatAgeRange,
  formatDistanceKm,
  formatDurationMinutes,
  MEETING_CATEGORY_META,
  type MeetingSummary,
} from '@together/shared';
import { AdminBadgeIcon } from './AdminBadgeIcon';

export interface MeetingCardProps {
  meeting: MeetingSummary;
  isAuthenticated: boolean;
  isAdmin?: boolean;
  onSelect?: (meeting: MeetingSummary) => void;
  onEdit?: (meetingId: string) => void;
  onAccept?: (meetingId: string) => void;
  onReject?: (meetingId: string) => void;
  onLeave?: (meetingId: string) => void;
  isResponding?: boolean;
  highlighted?: boolean;
}

const formatDatePl = (iso: string): string => {
  try {
    return new Intl.DateTimeFormat('pl-PL', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
};

export const MeetingCard: React.FC<MeetingCardProps> = ({
  meeting,
  isAuthenticated,
  isAdmin = false,
  onSelect,
  onEdit,
  onAccept,
  onReject,
  onLeave,
  isResponding = false,
  highlighted = false,
}) => {
  const isNow = meeting.mode === 'NOW';
  const isFull = meeting.status === 'FULL';
  const isArchived = meeting.isArchived;
  const isAccepted = meeting.myDecision === 'ACCEPTED';
  const isRejected = meeting.myDecision === 'REJECTED';
  const categoryMeta = MEETING_CATEGORY_META[meeting.category];
  const ageRangeLabel = formatAgeRange(meeting.ageMin, meeting.ageMax);
  const capacityLabel =
    meeting.maxParticipants !== null
      ? `${meeting.acceptedCount}/${meeting.maxParticipants}`
      : `${meeting.acceptedCount} (bez limitu)`;

  return (
    <Card
      p={{ base: 'sm', sm: 'md' }}
      shadow={highlighted ? 'md' : 'xs'}
      style={{
        borderColor: highlighted ? 'var(--mantine-color-teal-5)' : undefined,
        opacity: isArchived || isRejected ? 0.84 : 1,
        backgroundColor: isArchived
          ? 'light-dark(var(--mantine-color-gray-0), var(--mantine-color-dark-7))'
          : undefined,
        cursor: onSelect ? 'pointer' : undefined,
        transition: 'border-color 150ms ease, box-shadow 150ms ease',
      }}
      onClick={() => onSelect?.(meeting)}
    >
      <Stack gap="xs">
        <Group justify="space-between" align="flex-start" wrap="wrap" gap="xs">
          <Group gap={6} wrap="wrap" style={{ flex: 1, minWidth: 0 }}>
            {isArchived ? (
              <Badge
                color="gray"
                variant="outline"
                leftSection={<IconHistory size={13} />}
              >
                Archiwalne · {formatDatePl(meeting.startsAt)}
              </Badge>
            ) : isNow ? (
              <Badge
                color="orange"
                variant="light"
                leftSection={<IconFlame size={13} />}
              >
                Już tu jestem
              </Badge>
            ) : (
              <Badge
                color="teal"
                variant="light"
                leftSection={<IconCalendarEvent size={13} />}
              >
                {formatDatePl(meeting.startsAt)}
              </Badge>
            )}

            {meeting.distanceKm !== null && (
              <Badge color="blue" variant="outline">
                {formatDistanceKm(meeting.distanceKm)}
              </Badge>
            )}

            <Badge color={categoryMeta.color} variant="dot">
              {categoryMeta.label}
            </Badge>

            {meeting.durationMinutes !== null && (
              <Badge
                color="gray"
                variant="light"
                leftSection={<IconClock size={12} />}
              >
                {formatDurationMinutes(meeting.durationMinutes)}
              </Badge>
            )}

            {ageRangeLabel && (
              <Badge color="cyan" variant="light">
                Wiek: {ageRangeLabel}
              </Badge>
            )}

            {meeting.isCreator && (
              <Badge color="grape" variant="light">
                Twoje spotkanie
              </Badge>
            )}

            {isFull && (
              <Badge color="gray" variant="filled">
                Komplet miejsc
              </Badge>
            )}

            {isRejected && (
              <Badge color="gray" variant="outline" leftSection={<IconX size={12} />}>
                Odrzucone
              </Badge>
            )}
          </Group>

          <Group gap={4} wrap="nowrap">
            <IconUsers size={15} color="var(--mantine-color-dimmed)" />
            <Text size="xs" c="dimmed" fw={600}>
              {capacityLabel}
            </Text>
          </Group>
        </Group>

        <div>
          <Text fw={700} size="md" lineClamp={1}>
            {meeting.title}
          </Text>
          <Group gap={5} mt={2} wrap="nowrap">
            <IconMapPin size={14} color="var(--mantine-color-teal-6)" />
            <Text size="xs" c="dimmed" lineClamp={1}>
              {meeting.locationName} · organizuje <strong>{meeting.creatorName}</strong>
            </Text>
            {meeting.creatorIsAdmin && <AdminBadgeIcon size={14} />}
          </Group>
        </div>

        {meeting.description && (
          <Text size="sm" c="dimmed" lineClamp={2}>
            {meeting.description}
          </Text>
        )}

        {(meeting.isCreator || isAdmin) &&
          onEdit &&
          !isArchived &&
          meeting.status !== 'CANCELLED' && (
          <Group
            justify="flex-end"
            gap="xs"
            mt={4}
            onClick={(e) => e.stopPropagation()}
          >
            <Button
              size="xs"
              variant="light"
              color="teal"
              leftSection={<IconEdit size={14} />}
              onClick={() => onEdit(meeting.id)}
            >
              Edytuj
            </Button>
          </Group>
        )}

        {!meeting.isCreator && (isAccepted || !isArchived) && (
          <Group
            justify="flex-end"
            gap="xs"
            mt={4}
            wrap="wrap"
            onClick={(e) => e.stopPropagation()}
          >
            {isAccepted ? (
              <Group gap="xs" wrap="wrap">
                <Badge
                  color={isArchived ? 'gray' : 'teal'}
                  size="lg"
                  leftSection={<IconCheck size={14} />}
                >
                  {isArchived ? 'Brałeś(aś) udział' : 'Zaakceptowano — bierzesz udział!'}
                </Badge>
                {!isArchived && onLeave && (
                  <Button
                    size="xs"
                    variant="subtle"
                    color="red"
                    leftSection={<IconLogout2 size={14} />}
                    disabled={isResponding}
                    onClick={() => onLeave(meeting.id)}
                  >
                    Wypisz się
                  </Button>
                )}
              </Group>
            ) : (
              <>
                {!isRejected && (
                  <Tooltip
                    label="Zaloguj się, aby odpowiedzieć na spotkanie"
                    disabled={isAuthenticated}
                  >
                    <Button
                      size="xs"
                      variant="subtle"
                      color="gray"
                      leftSection={<IconX size={14} />}
                      disabled={isResponding}
                      onClick={() => onReject?.(meeting.id)}
                    >
                      Odrzuć
                    </Button>
                  </Tooltip>
                )}
                <Tooltip
                  label={
                    !isAuthenticated
                      ? 'Zaloguj się, aby dołączyć'
                      : isFull
                        ? 'Brak wolnych miejsc'
                        : 'Dołącz i powiadom organizatora'
                  }
                  disabled={isAuthenticated && !isFull}
                >
                  <Button
                    size="xs"
                    color="teal"
                    leftSection={<IconCheck size={14} />}
                    disabled={isFull || isResponding}
                    loading={isResponding}
                    onClick={() => onAccept?.(meeting.id)}
                  >
                    {isRejected ? 'Zmień zdanie i dołącz' : 'Akceptuj'}
                  </Button>
                </Tooltip>
              </>
            )}
          </Group>
        )}
      </Stack>
    </Card>
  );
};
