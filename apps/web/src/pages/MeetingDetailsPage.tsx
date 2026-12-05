import type React from 'react';
import { useState } from 'react';
import {
  Alert,
  Anchor,
  Badge,
  Button,
  Card,
  Container,
  Divider,
  Group,
  Loader,
  Menu,
  Paper,
  Stack,
  Tabs,
  Text,
  Title,
} from '@mantine/core';
import { useMediaQuery } from '@mantine/hooks';
import {
  IconArrowLeft,
  IconBellOff,
  IconBellPlus,
  IconBrandGoogle,
  IconCalendarEvent,
  IconCalendarPlus,
  IconCheck,
  IconClock,
  IconCopy,
  IconDownload,
  IconEdit,
  IconFlag,
  IconFlame,
  IconHeartHandshake,
  IconHistory,
  IconLock,
  IconLogout2,
  IconMapPin,
  IconMessageCircle,
  IconMessages,
  IconShare,
  IconShieldCheck,
  IconThumbUp,
  IconTrash,
  IconTrashX,
  IconUsers,
  IconX,
} from '@tabler/icons-react';
import { Link, useNavigate, useParams } from '@tanstack/react-router';
import { notifications } from '@mantine/notifications';
import {
  formatAgeRange,
  formatArrivalStatus,
  formatDistanceKm,
  formatDurationMinutes,
  MEETING_CATEGORY_META,
} from '@together/shared';
import {
  useCancelMeeting,
  useCreateMeetingComment,
  useCurrentUser,
  useEndorseParticipant,
  useHardDeleteMeeting,
  useJoinWaitlist,
  useLeaveMeeting,
  useLeaveWaitlist,
  useMeetingChat,
  useMeetingDetails,
  useRespondToMeeting,
  useSendMeetingChat,
  useUpdateArrivalStatus,
} from '../api/hooks';
import { AdminBadgeIcon } from '../components/AdminBadgeIcon';
import { MeetingsMap } from '../components/MeetingsMap';
import { ReportModal } from '../components/ReportModal';
import { UserAvatar } from '../components/UserAvatar';
import { MeetingChatSection } from '../features/meetings/MeetingChatSection';
import { MeetingCommentsSection } from '../features/meetings/MeetingCommentsSection';
import { buildGoogleCalendarUrl, downloadIcsFile } from '../lib/calendar';
import {
  showConfirmCancelMeetingToast,
  showConfirmHardDeleteMeetingToast,
  showConfirmLeaveMeetingToast,
} from '../lib/confirmLeaveToast';
import { canUseNativeShare, shareLink } from '../lib/share';

export const MeetingDetailsPage: React.FC = () => {
  const { meetingId } = useParams({ from: '/meetings/$meetingId' });
  const navigate = useNavigate();
  const { data: user } = useCurrentUser();
  const { data: meeting, isLoading, error } = useMeetingDetails(meetingId);
  const respond = useRespondToMeeting();
  const leave = useLeaveMeeting();
  const cancel = useCancelMeeting();
  const hardDelete = useHardDeleteMeeting();
  const createComment = useCreateMeetingComment();
  const endorse = useEndorseParticipant();
  const canAccessChat = Boolean(
    user && meeting && (meeting.isCreator || meeting.myDecision === 'ACCEPTED'),
  );
  const { data: chatData, isLoading: chatLoading } = useMeetingChat(meetingId, canAccessChat);
  const sendChat = useSendMeetingChat();
  const updateArrival = useUpdateArrivalStatus();
  const joinWaitlist = useJoinWaitlist();
  const leaveWaitlist = useLeaveWaitlist();
  const [reportTarget, setReportTarget] = useState<{
    targetType: 'MEETING' | 'COMMENT';
    targetId: string;
    targetLabel: string;
  } | null>(null);
  const isMobile = useMediaQuery('(max-width: 48em)');

  if (isLoading) {
    return (
      <Group justify="center" py="xl">
        <Loader color="teal" />
      </Group>
    );
  }

  if (error || !meeting) {
    return (
      <Container size="sm" py="xl">
        <Alert color="red" title="Nie znaleziono spotkania">
          To spotkanie mogło zostać usunięte lub link jest nieprawidłowy.
        </Alert>
      </Container>
    );
  }

  const handleRespond = async (decision: 'ACCEPTED' | 'REJECTED') => {
    if (!user) {
      notifications.show({
        title: 'Wymagane konto',
        message: 'Zaloguj się, aby dołączyć do spotkania.',
        color: 'blue',
      });
      void navigate({ to: '/login' });
      return;
    }

    try {
      await respond.mutateAsync({ id: meeting.id, decision });
      notifications.show({
        title: decision === 'ACCEPTED' ? 'Dołączono!' : 'Odrzucono spotkanie',
        message:
          decision === 'ACCEPTED'
            ? `Powiadomiliśmy ${meeting.creatorName} mailem, że bierzesz udział!`
            : 'Twoja decyzja została zapisana.',
        color: decision === 'ACCEPTED' ? 'teal' : 'gray',
      });
    } catch (err) {
      notifications.show({
        title: 'Błąd',
        message: err instanceof Error ? err.message : 'Spróbuj ponownie.',
        color: 'red',
      });
    }
  };

  const handleCancel = () => {
    showConfirmCancelMeetingToast({
      meetingId: meeting.id,
      meetingTitle: meeting.title,
      acceptedCount: meeting.acceptedCount,
      onConfirm: async () => {
        try {
          await cancel.mutateAsync(meeting.id);
          notifications.show({
            title: 'Spotkanie anulowane',
            message:
              meeting.acceptedCount > 0
                ? 'Spotkanie zostało zdjęte z mapy, a zapisani uczestnicy otrzymali powiadomienie e-mail.'
                : 'Spotkanie zostało zdjęte z mapy.',
            color: 'gray',
          });
          void navigate({ to: '/' });
        } catch (err) {
          notifications.show({
            title: 'Błąd',
            message:
              err instanceof Error ? err.message : 'Nie udało się anulować spotkania.',
            color: 'red',
          });
        }
      },
    });
  };

  const isAdmin = user?.role === 'ADMIN';

  const handleHardDelete = () => {
    showConfirmHardDeleteMeetingToast({
      meetingId: meeting.id,
      meetingTitle: meeting.title,
      acceptedCount: meeting.acceptedCount,
      onConfirm: async () => {
        try {
          await hardDelete.mutateAsync(meeting.id);
          notifications.show({
            title: 'Spotkanie trwale usunięte',
            message: 'Spotkanie zostało całkowicie skasowane z bazy danych.',
            color: 'red',
          });
          void navigate({ to: '/' });
        } catch (err) {
          notifications.show({
            title: 'Błąd',
            message:
              err instanceof Error ? err.message : 'Nie udało się usunąć spotkania.',
            color: 'red',
          });
        }
      },
    });
  };

  const handleLeave = () => {
    showConfirmLeaveMeetingToast({
      meetingId: meeting.id,
      meetingTitle: meeting.title,
      onConfirm: async () => {
        try {
          await leave.mutateAsync(meeting.id);
          notifications.show({
            title: 'Wypisano ze spotkania',
            message: `Powiadomiliśmy ${meeting.creatorName} o Twojej rezygnacji.`,
            color: 'gray',
          });
        } catch (err) {
          notifications.show({
            title: 'Błąd',
            message: err instanceof Error ? err.message : 'Nie udało się wypisać ze spotkania.',
            color: 'red',
          });
        }
      },
    });
  };

  const formattedDate = new Intl.DateTimeFormat('pl-PL', {
    dateStyle: 'full',
    timeStyle: 'short',
  }).format(new Date(meeting.startsAt));

  const meetingUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/meetings/${meeting.id}`
      : `/meetings/${meeting.id}`;

  const handleShareMeeting = async () => {
    const outcome = await shareLink({
      title: `${meeting.title} — together.pl`,
      text: `Spotkanie w ${meeting.locationName} (${formattedDate})`,
      url: meetingUrl,
    });

    if (outcome === 'copied') {
      notifications.show({
        title: 'Skopiowano link',
        message: 'Możesz teraz udostępnić link do spotkania znajomym.',
        color: 'teal',
      });
    } else if (outcome === 'failed') {
      notifications.show({
        title: 'Nie udało się udostępnić linku',
        message: meetingUrl,
        color: 'yellow',
      });
    }
  };

  return (
    <Container size="md" py={{ base: 'xs', sm: 'sm' }} px={{ base: 0, sm: 'md' }}>
      <Stack gap="md">
        <Group justify="space-between" wrap="wrap" gap="xs">
          <Button
            component={Link}
            to="/"
            variant="subtle"
            color="gray"
            size="xs"
            px="xs"
            leftSection={<IconArrowLeft size={16} />}
          >
            Wróć do mapy
          </Button>

          <Group gap="xs" wrap="wrap">
            <Button
              variant="light"
              color="teal"
              size="xs"
              leftSection={<IconShare size={15} />}
              onClick={() => void handleShareMeeting()}
            >
              {canUseNativeShare() ? 'Udostępnij' : 'Kopiuj link'}
            </Button>

            {!meeting.isArchived && meeting.status !== 'CANCELLED' && (
              <Menu shadow="md" width={210} position="bottom-end">
                <Menu.Target>
                  <Button
                    variant="light"
                    color="blue"
                    size="xs"
                    leftSection={<IconCalendarPlus size={15} />}
                  >
                    Dodaj do kalendarza
                  </Button>
                </Menu.Target>
                <Menu.Dropdown>
                  <Menu.Item
                    leftSection={<IconBrandGoogle size={15} />}
                    component="a"
                    href={buildGoogleCalendarUrl(meeting, meetingUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Google Calendar
                  </Menu.Item>
                  <Menu.Item
                    leftSection={<IconDownload size={15} />}
                    onClick={() => downloadIcsFile(meeting, meetingUrl)}
                  >
                    Pobierz plik .ics
                  </Menu.Item>
                </Menu.Dropdown>
              </Menu>
            )}

            {user && (
              <Button
                variant="light"
                color="grape"
                size="xs"
                leftSection={<IconCopy size={15} />}
                onClick={() =>
                  void navigate({
                    to: '/meetings/new',
                    search: { from: meeting.id },
                  })
                }
              >
                Utwórz podobne
              </Button>
            )}

            {user && !meeting.isCreator && (
              <Button
                variant="subtle"
                color="red"
                size="xs"
                leftSection={<IconFlag size={14} />}
                onClick={() =>
                  setReportTarget({
                    targetType: 'MEETING',
                    targetId: meeting.id,
                    targetLabel: `spotkanie „${meeting.title}”`,
                  })
                }
              >
                Zgłoś
              </Button>
            )}
          </Group>
        </Group>

        <Card p={{ base: 'md', sm: 'xl' }} shadow="sm">
          <Stack gap="md">
            <Group justify="space-between" align="flex-start" wrap="wrap" gap="xs">
              <Group gap="xs" wrap="wrap">
                {meeting.mode === 'NOW' ? (
                  <Badge color="orange" size="lg" leftSection={<IconFlame size={15} />}>
                    Już tu jestem!
                  </Badge>
                ) : (
                  <Badge color="teal" size="lg" leftSection={<IconCalendarEvent size={15} />}>
                    {formattedDate}
                  </Badge>
                )}

                <Badge
                  color={MEETING_CATEGORY_META[meeting.category].color}
                  variant="dot"
                  size="lg"
                >
                  {MEETING_CATEGORY_META[meeting.category].label}
                </Badge>

                {meeting.distanceKm !== null && (
                  <Badge color="blue" variant="outline" size="lg">
                    {formatDistanceKm(meeting.distanceKm)} od Ciebie
                  </Badge>
                )}

                {meeting.durationMinutes !== null && (
                  <Badge
                    color="gray"
                    variant="light"
                    size="lg"
                    leftSection={<IconClock size={15} />}
                  >
                    Czas trwania: {formatDurationMinutes(meeting.durationMinutes)}
                  </Badge>
                )}

                {formatAgeRange(meeting.ageMin, meeting.ageMax) && (
                  <Badge color="cyan" variant="light" size="lg">
                    Wiek: {formatAgeRange(meeting.ageMin, meeting.ageMax)}
                  </Badge>
                )}

                {meeting.isArchived && (
                  <Badge color="gray" variant="outline" size="lg" leftSection={<IconHistory size={15} />}>
                    Archiwalne
                  </Badge>
                )}

                {meeting.status === 'FULL' && (
                  <Badge color="gray" size="lg">
                    Komplet miejsc
                  </Badge>
                )}

                {meeting.waitlistCount > 0 && (
                  <Badge color="indigo" variant="light" size="lg">
                    Lista rezerwowa: {meeting.waitlistCount} os.
                  </Badge>
                )}

                {meeting.status === 'CANCELLED' && (
                  <Badge color="red" size="lg">
                    Anulowane
                  </Badge>
                )}

                {meeting.myDecision === 'REJECTED' && (
                  <Badge color="gray" variant="outline" size="lg" leftSection={<IconX size={14} />}>
                    Odrzucone przez Ciebie
                  </Badge>
                )}
              </Group>

              <Group gap={6}>
                <IconUsers size={18} color="var(--mantine-color-teal-6)" />
                <Text fw={700} size="sm">
                  {meeting.maxParticipants !== null
                    ? `${meeting.acceptedCount} / ${meeting.maxParticipants} uczestników`
                    : `${meeting.acceptedCount} uczestników (bez limitu)`}
                </Text>
              </Group>
            </Group>

            <div>
              <Title order={2}>{meeting.title}</Title>
              <Group gap={6} mt={4}>
                <IconMapPin size={16} color="var(--mantine-color-teal-6)" />
                <Text c="dimmed" size="sm">
                  {meeting.locationName} · organizator:{' '}
                  <Anchor
                    component="button"
                    type="button"
                    size="sm"
                    fw={700}
                    c="teal.6"
                    onClick={() =>
                      void navigate({
                        to: '/users/$userId',
                        params: { userId: meeting.creatorId },
                      })
                    }
                  >
                    {meeting.creatorName}
                  </Anchor>
                </Text>
                {meeting.creatorIsAdmin && <AdminBadgeIcon size={15} />}
              </Group>
            </div>

            {meeting.description && <Text size="md">{meeting.description}</Text>}

            <MeetingsMap meetings={[meeting]} height={isMobile ? 220 : 280} />

            <Divider />

            <div>
              <Text fw={600} size="sm" mb="xs">
                Osoby, które zaakceptowały spotkanie ({meeting.participants.length})
              </Text>
              {meeting.participants.length === 0 ? (
                <Text size="sm" c="dimmed">
                  Nikt jeszcze nie dołączył. Bądź pierwszą osobą!
                </Text>
              ) : (
                <Group gap="sm">
                  {meeting.participants.map((p) => {
                    const arrivalLabel = formatArrivalStatus(
                      p.arrivalStatus,
                      p.arrivalEtaMinutes,
                    );
                    const arrivalColor =
                      p.arrivalStatus === 'ARRIVED'
                        ? 'green'
                        : p.arrivalStatus === 'LATE'
                          ? 'orange'
                          : 'blue';
                    return (
                      <Group key={p.userId} gap={6}>
                        <Badge
                          size="lg"
                          variant="light"
                          color="teal"
                          style={{ cursor: 'pointer' }}
                          onClick={() =>
                            void navigate({
                              to: '/users/$userId',
                              params: { userId: p.userId },
                            })
                          }
                          leftSection={
                            <UserAvatar
                              name={p.displayName}
                              avatarUrl={p.avatarUrl}
                              size={18}
                              color="teal"
                            />
                          }
                          rightSection={p.isAdmin ? <AdminBadgeIcon size={14} /> : undefined}
                        >
                          {p.displayName}
                        </Badge>
                        {arrivalLabel && (
                          <Badge size="sm" variant="dot" color={arrivalColor}>
                            {arrivalLabel}
                          </Badge>
                        )}
                      </Group>
                    );
                  })}
                </Group>
              )}
            </div>

            <Divider />

            {meeting.myDecision === 'ACCEPTED' &&
              !meeting.isArchived &&
              meeting.status !== 'CANCELLED' && (() => {
                const myParticipant = meeting.participants.find((p) => p.userId === user?.id);
                const myStatus = myParticipant?.arrivalStatus ?? null;
                const myEta = myParticipant?.arrivalEtaMinutes ?? null;

                const quickStatuses: Array<{
                  label: string;
                  status: 'ON_THE_WAY' | 'ARRIVED' | 'LATE';
                  etaMinutes: number | null;
                  color: string;
                }> = [
                    { label: 'Już idę (10 min)', status: 'ON_THE_WAY', etaMinutes: 10, color: 'blue' },
                    { label: 'Już idę (20 min)', status: 'ON_THE_WAY', etaMinutes: 20, color: 'blue' },
                    { label: 'Jestem na miejscu', status: 'ARRIVED', etaMinutes: null, color: 'green' },
                    { label: 'Spóźnię się (15 min)', status: 'LATE', etaMinutes: 15, color: 'orange' },
                  ];

                return (
                  <Paper withBorder p="md" radius="md">
                    <Stack gap="xs">
                      <Text fw={600} size="sm">
                        Szybki status dotarcia
                      </Text>
                      <Group gap="xs" wrap="wrap">
                        {quickStatuses.map((opt) => {
                          const isSelected =
                            myStatus === opt.status &&
                            (opt.etaMinutes === null || myEta === opt.etaMinutes);
                          return (
                            <Button
                              key={opt.label}
                              size="compact-sm"
                              variant={isSelected ? 'filled' : 'light'}
                              color={opt.color}
                              loading={updateArrival.isPending}
                              onClick={async () => {
                                await updateArrival.mutateAsync({
                                  meetingId: meeting.id,
                                  input: { status: opt.status, etaMinutes: opt.etaMinutes },
                                });
                                notifications.show({
                                  title: 'Zaktualizowano status',
                                  message: opt.label,
                                  color: opt.color,
                                });
                              }}
                            >
                              {opt.label}
                            </Button>
                          );
                        })}
                        {myStatus && (
                          <Button
                            size="compact-sm"
                            variant="subtle"
                            color="gray"
                            loading={updateArrival.isPending}
                            onClick={() =>
                              void updateArrival.mutateAsync({
                                meetingId: meeting.id,
                                input: { status: null, etaMinutes: null },
                              })
                            }
                          >
                            Wyczyść
                          </Button>
                        )}
                      </Group>
                    </Stack>
                  </Paper>
                );
              })()}

            <Group justify="space-between" wrap="wrap" gap="sm">
              {meeting.isCreator ? (
                <Group wrap="wrap">
                  <Button
                    color="teal"
                    variant="light"
                    leftSection={<IconEdit size={16} />}
                    disabled={meeting.status === 'CANCELLED' || meeting.isArchived}
                    onClick={() =>
                      void navigate({
                        to: '/meetings/$meetingId/edit',
                        params: { meetingId: meeting.id },
                      })
                    }
                  >
                    Edytuj spotkanie
                  </Button>
                  <Button
                    color="red"
                    variant="light"
                    leftSection={<IconTrash size={16} />}
                    loading={cancel.isPending}
                    disabled={meeting.status === 'CANCELLED'}
                    onClick={handleCancel}
                  >
                    Anuluj spotkanie
                  </Button>
                  {isAdmin && (
                    <Button
                      color="red"
                      variant="filled"
                      leftSection={<IconTrashX size={16} />}
                      loading={hardDelete.isPending}
                      onClick={handleHardDelete}
                    >
                      Usuń trwale
                    </Button>
                  )}
                </Group>
              ) : (
                <Group wrap="wrap">
                  {meeting.myDecision === 'ACCEPTED' ? (
                    <>
                      <Badge
                        color={meeting.isArchived ? 'gray' : 'teal'}
                        size="xl"
                        leftSection={<IconCheck size={16} />}
                      >
                        {meeting.isArchived
                          ? 'Brałeś(aś) udział'
                          : 'Zaakceptowano — bierzesz udział!'}
                      </Badge>
                      {!meeting.isArchived && meeting.status !== 'CANCELLED' && (
                        <Button
                          color="red"
                          variant="light"
                          size="md"
                          leftSection={<IconLogout2 size={18} />}
                          loading={leave.isPending}
                          onClick={handleLeave}
                        >
                          Wypisz się ze spotkania
                        </Button>
                      )}
                    </>
                  ) : (
                    <>
                      <Button
                        color="teal"
                        size="md"
                        leftSection={<IconCheck size={18} />}
                        disabled={meeting.status !== 'OPEN' || meeting.isArchived}
                        loading={respond.isPending}
                        onClick={() => void handleRespond('ACCEPTED')}
                      >
                        {meeting.myDecision === 'REJECTED'
                          ? 'Zmień zdanie i dołącz'
                          : 'Akceptuj i dołącz'}
                      </Button>
                      {meeting.status === 'FULL' && !meeting.isArchived && (
                        <Button
                          color={meeting.isOnWaitlist ? 'gray' : 'indigo'}
                          variant={meeting.isOnWaitlist ? 'light' : 'filled'}
                          size="md"
                          leftSection={
                            meeting.isOnWaitlist ? (
                              <IconBellOff size={18} />
                            ) : (
                              <IconBellPlus size={18} />
                            )
                          }
                          loading={joinWaitlist.isPending || leaveWaitlist.isPending}
                          onClick={async () => {
                            if (!user) {
                              notifications.show({
                                title: 'Wymagane konto',
                                message: 'Zaloguj się, aby zapisać się na listę rezerwową.',
                                color: 'blue',
                              });
                              void navigate({ to: '/login' });
                              return;
                            }
                            try {
                              if (meeting.isOnWaitlist) {
                                await leaveWaitlist.mutateAsync(meeting.id);
                                notifications.show({
                                  title: 'Wypisano z listy rezerwowej',
                                  message: 'Nie wyślemy powiadomienia o wolnym miejscu.',
                                  color: 'gray',
                                });
                              } else {
                                await joinWaitlist.mutateAsync(meeting.id);
                                notifications.show({
                                  title: 'Zapisano na listę rezerwową!',
                                  message:
                                    'Wyślemy Ci e-mail od razu, gdy zwolni się miejsce na to spotkanie.',
                                  color: 'indigo',
                                });
                              }
                            } catch (err) {
                              notifications.show({
                                title: 'Błąd',
                                message:
                                  err instanceof Error ? err.message : 'Spróbuj ponownie.',
                                color: 'red',
                              });
                            }
                          }}
                        >
                          {meeting.isOnWaitlist
                            ? 'Wypisz z listy rezerwowej'
                            : 'Powiadom, gdy zwolni się miejsce'}
                        </Button>
                      )}
                      {meeting.myDecision !== 'REJECTED' && (
                        <Button
                          color="gray"
                          variant="light"
                          size="md"
                          leftSection={<IconX size={18} />}
                          disabled={meeting.status === 'CANCELLED' || meeting.isArchived}
                          loading={respond.isPending}
                          onClick={() => void handleRespond('REJECTED')}
                        >
                          Odrzuć
                        </Button>
                      )}
                    </>
                  )}
                </Group>
              )}

              {isAdmin && !meeting.isCreator && (
                <Group gap="xs" wrap="wrap">
                  <Badge color="red" variant="light" leftSection={<IconShieldCheck size={12} />}>
                    Admin
                  </Badge>
                  <Button
                    size="xs"
                    color="teal"
                    variant="light"
                    leftSection={<IconEdit size={14} />}
                    disabled={meeting.status === 'CANCELLED'}
                    onClick={() =>
                      void navigate({
                        to: '/meetings/$meetingId/edit',
                        params: { meetingId: meeting.id },
                      })
                    }
                  >
                    Edytuj
                  </Button>
                  <Button
                    size="xs"
                    color="red"
                    variant="light"
                    leftSection={<IconTrash size={14} />}
                    loading={cancel.isPending}
                    disabled={meeting.status === 'CANCELLED'}
                    onClick={handleCancel}
                  >
                    Anuluj
                  </Button>
                  <Button
                    size="xs"
                    color="red"
                    variant="filled"
                    leftSection={<IconTrashX size={14} />}
                    loading={hardDelete.isPending}
                    onClick={handleHardDelete}
                  >
                    Usuń trwale
                  </Button>
                </Group>
              )}
            </Group>

            <Divider />

            {meeting.isArchived &&
              meeting.status !== 'CANCELLED' &&
              user &&
              (meeting.isCreator || meeting.myDecision === 'ACCEPTED') && (() => {
                const targets: Array<{
                  userId: string;
                  displayName: string;
                  roleLabel: string;
                }> = [];
                if (!meeting.isCreator) {
                  targets.push({
                    userId: meeting.creatorId,
                    displayName: meeting.creatorName,
                    roleLabel: 'Organizator',
                  });
                }
                for (const p of meeting.participants) {
                  if (p.userId !== user.id) {
                    targets.push({
                      userId: p.userId,
                      displayName: p.displayName,
                      roleLabel: 'Uczestnik',
                    });
                  }
                }
                if (targets.length === 0) return null;

                return (
                  <>
                    <Paper withBorder p="md" radius="md">
                      <Stack gap="sm">
                        <Group gap={8}>
                          <IconHeartHandshake size={18} color="var(--mantine-color-teal-6)" />
                          <Text fw={700} size="sm">
                            Potwierdź udane spotkanie
                          </Text>
                        </Group>
                        <Text size="xs" c="dimmed">
                          Spotkanie się zakończyło — poleć osoby, z którymi świetnie spędziłeś(aś)
                          czas. Polecenia budują zaufanie w społeczności.
                        </Text>
                        <Group gap="xs">
                          {targets.map((target) => {
                            const alreadyEndorsed = meeting.myEndorsedUserIds.includes(
                              target.userId,
                            );
                            return (
                              <Button
                                key={target.userId}
                                size="xs"
                                variant={alreadyEndorsed ? 'light' : 'outline'}
                                color="teal"
                                disabled={alreadyEndorsed}
                                loading={endorse.isPending}
                                leftSection={
                                  alreadyEndorsed ? (
                                    <IconCheck size={14} />
                                  ) : (
                                    <IconThumbUp size={14} />
                                  )
                                }
                                onClick={async () => {
                                  try {
                                    await endorse.mutateAsync({
                                      meetingId: meeting.id,
                                      toUserId: target.userId,
                                    });
                                    notifications.show({
                                      title: 'Dodano polecenie',
                                      message: `Polecono: ${target.displayName}`,
                                      color: 'teal',
                                    });
                                  } catch (err) {
                                    notifications.show({
                                      title: 'Błąd',
                                      message:
                                        err instanceof Error
                                          ? err.message
                                          : 'Nie udało się zapisać polecenia.',
                                      color: 'red',
                                    });
                                  }
                                }}
                              >
                                {alreadyEndorsed
                                  ? `Polecono: ${target.displayName}`
                                  : `Poleć ${target.displayName} (${target.roleLabel})`}
                              </Button>
                            );
                          })}
                        </Group>
                      </Stack>
                    </Paper>
                    <Divider />
                  </>
                );
              })()}

            <Tabs defaultValue="comments" color="teal">
              <Tabs.List mb="md" grow={Boolean(isMobile)}>
                <Tabs.Tab value="comments" leftSection={<IconMessageCircle size={15} />}>
                  Komentarze ({meeting.comments.length})
                </Tabs.Tab>
                <Tabs.Tab
                  value="chat"
                  leftSection={canAccessChat ? <IconMessages size={15} /> : <IconLock size={15} />}
                >
                  Czat{canAccessChat && chatData ? ` (${chatData.messages.length})` : ''}
                </Tabs.Tab>
              </Tabs.List>

              <Tabs.Panel value="comments">
                <MeetingCommentsSection
                  comments={meeting.comments}
                  isAuthenticated={Boolean(user)}
                  currentUserId={user?.id}
                  isSubmitting={createComment.isPending}
                  serverError={createComment.error?.message ?? null}
                  onLoginClick={() => void navigate({ to: '/login' })}
                  onAuthorClick={(userId) =>
                    void navigate({ to: '/users/$userId', params: { userId } })
                  }
                  onReportComment={(commentId, authorName) =>
                    setReportTarget({
                      targetType: 'COMMENT',
                      targetId: commentId,
                      targetLabel: `komentarz (${authorName})`,
                    })
                  }
                  onAddComment={async (values) => {
                    await createComment.mutateAsync({
                      meetingId: meeting.id,
                      input: values,
                    });
                  }}
                />
              </Tabs.Panel>

              <Tabs.Panel value="chat">
                {canAccessChat && user ? (
                  <MeetingChatSection
                    messages={chatData?.messages ?? []}
                    currentUserId={user.id}
                    isLoading={chatLoading}
                    isSending={sendChat.isPending}
                    serverError={sendChat.error?.message ?? null}
                    onAuthorClick={(userId) =>
                      void navigate({ to: '/users/$userId', params: { userId } })
                    }
                    onSendMessage={async (content) => {
                      await sendChat.mutateAsync({
                        meetingId: meeting.id,
                        input: { content },
                      });
                    }}
                  />
                ) : (
                  <Alert color="gray" variant="light" icon={<IconLock size={16} />}>
                    Czat prywatny jest dostępny wyłącznie dla organizatora oraz osób, które
                    zaakceptowały udział w spotkaniu. Dołącz do spotkania, aby ustalić szczegóły
                    zbiórki na żywo!
                  </Alert>
                )}
              </Tabs.Panel>
            </Tabs>
          </Stack>
        </Card>
      </Stack>

      {reportTarget && (
        <ReportModal
          opened={Boolean(reportTarget)}
          onClose={() => setReportTarget(null)}
          targetType={reportTarget.targetType}
          targetId={reportTarget.targetId}
          targetLabel={reportTarget.targetLabel}
        />
      )}
    </Container>
  );
};
