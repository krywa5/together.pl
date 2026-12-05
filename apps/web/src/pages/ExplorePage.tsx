import type React from 'react';
import { useState } from 'react';
import {
  Alert,
  Button,
  CloseButton,
  Grid,
  Group,
  Loader,
  Paper,
  ScrollArea,
  SegmentedControl,
  Select,
  Stack,
  Switch,
  Text,
  TextInput,
  Title,
} from '@mantine/core';
import { useDebouncedValue } from '@mantine/hooks';
import { IconBell, IconInfoCircle, IconMapPinPlus, IconSearch } from '@tabler/icons-react';
import { Link, useNavigate } from '@tanstack/react-router';
import { notifications } from '@mantine/notifications';
import {
  MEETING_CATEGORY_LIST,
  type MeetingCategory,
  type MeetingMode,
} from '@together/shared';
import {
  useCurrentUser,
  useLeaveMeeting,
  useMeetings,
  useRespondToMeeting,
} from '../api/hooks';
import { MeetingCard } from '../components/MeetingCard';
import { MeetingsMap } from '../components/MeetingsMap';
import { showConfirmLeaveMeetingToast } from '../lib/confirmLeaveToast';

type FilterTab = 'ALL' | 'NOW' | 'SCHEDULED' | 'ARCHIVED';

export const ExplorePage: React.FC = () => {
  const navigate = useNavigate();
  const { data: user } = useCurrentUser();
  const [filter, setFilter] = useState<FilterTab>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<MeetingCategory | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch] = useDebouncedValue(searchQuery, 250);
  const [onlyWithinMyRadius, setOnlyWithinMyRadius] = useState(false);
  const [showRejected, setShowRejected] = useState(false);

  const hasHome = user?.homeLat !== null && user?.homeLng !== null && user !== null && user !== undefined;

  const queryParams = {
    mode: (filter === 'NOW' || filter === 'SCHEDULED' ? filter : undefined) as
      | MeetingMode
      | undefined,
    category: categoryFilter ?? undefined,
    q: debouncedSearch.trim() || undefined,
    includeRejected: user && showRejected ? true : undefined,
    onlyArchived: filter === 'ARCHIVED' ? true : undefined,
    lat: onlyWithinMyRadius && hasHome ? (user.homeLat ?? undefined) : undefined,
    lng: onlyWithinMyRadius && hasHome ? (user.homeLng ?? undefined) : undefined,
    radiusKm:
      onlyWithinMyRadius && hasHome ? user.notificationRadiusKm : undefined,
  };

  const { data, isLoading, error } = useMeetings(queryParams);
  const respondMutation = useRespondToMeeting();
  const leaveMutation = useLeaveMeeting();

  const meetings = data?.meetings ?? [];

  const handleRespond = async (meetingId: string, decision: 'ACCEPTED' | 'REJECTED') => {
    if (!user) {
      notifications.show({
        title: 'Wymagane konto',
        message: 'Zaloguj się lub załóż konto, aby akceptować lub odrzucać spotkania.',
        color: 'blue',
      });
      void navigate({ to: '/login' });
      return;
    }

    try {
      await respondMutation.mutateAsync({ id: meetingId, decision });
      notifications.show({
        title: decision === 'ACCEPTED' ? 'Dołączono do spotkania!' : 'Spotkanie odrzucone',
        message:
          decision === 'ACCEPTED'
            ? 'Twórca spotkania właśnie otrzymał powiadomienie e-mail.'
            : 'Ukryliśmy to spotkanie z Twojej listy.',
        color: decision === 'ACCEPTED' ? 'teal' : 'gray',
      });
    } catch (err) {
      notifications.show({
        title: 'Nie udało się zapisać odpowiedzi',
        message: err instanceof Error ? err.message : 'Spróbuj ponownie.',
        color: 'red',
      });
    }
  };

  const handleLeave = (meetingId: string, meetingTitle?: string) => {
    showConfirmLeaveMeetingToast({
      meetingId,
      meetingTitle,
      onConfirm: async () => {
        try {
          await leaveMutation.mutateAsync(meetingId);
          notifications.show({
            title: 'Wypisano ze spotkania',
            message: 'Organizator otrzymał powiadomienie e-mail.',
            color: 'gray',
          });
        } catch (err) {
          notifications.show({
            title: 'Nie udało się wypisać',
            message: err instanceof Error ? err.message : 'Spróbuj ponownie.',
            color: 'red',
          });
        }
      },
    });
  };

  return (
    <Stack gap="md">
      {user && !hasHome && (
        <Alert
          color="teal"
          variant="light"
          icon={<IconBell size={18} />}
          title="Ustaw swoją lokalizację i promień powiadomień (0–100 km)"
        >
          <Group justify="space-between" align="center">
            <Text size="sm">
              Wskaż na mapie swoją okolicę, aby dostawać powiadomienia e-mail o nowych spotkaniach w
              pobliżu.
            </Text>
            <Button component={Link} to="/settings" size="xs" color="teal">
              Przejdź do ustawień
            </Button>
          </Group>
        </Alert>
      )}

      <Grid gutter="lg">
        <Grid.Col span={{ base: 12, md: 7 }}>
          <MeetingsMap
            meetings={meetings}
            homeLocation={
              hasHome && user.homeLat !== null && user.homeLng !== null
                ? {
                    lat: user.homeLat,
                    lng: user.homeLng,
                    radiusKm: user.notificationRadiusKm,
                  }
                : null
            }
            onSelectMeeting={(m) =>
              void navigate({ to: '/meetings/$meetingId', params: { meetingId: m.id } })
            }
          />
        </Grid.Col>

        <Grid.Col span={{ base: 12, md: 5 }}>
          <Stack gap="sm" h="calc(100vh - 196px)">
            <Group justify="space-between" align="center">
              <div>
                <Title order={3}>Spotkania w okolicy</Title>
                <Text size="xs" c="dimmed">
                  Kliknij „Akceptuj”, aby dołączyć i powiadomić twórcę spotkania.
                </Text>
              </div>
              <Button
                component={Link}
                to="/meetings/new"
                size="xs"
                color="teal"
                leftSection={<IconMapPinPlus size={15} />}
              >
                Nowe spotkanie
              </Button>
            </Group>

            <SegmentedControl
              fullWidth
              size="xs"
              color={filter === 'ARCHIVED' ? 'gray' : 'teal'}
              value={filter}
              onChange={(v) => setFilter(v as FilterTab)}
              data={[
                { value: 'ALL', label: 'Wszystkie' },
                { value: 'NOW', label: 'Już teraz' },
                { value: 'SCHEDULED', label: 'Zaplanowane' },
                { value: 'ARCHIVED', label: 'Archiwalne' },
              ]}
            />

            <TextInput
              size="xs"
              placeholder="Szukaj po frazie, miejscu lub mieście..."
              leftSection={<IconSearch size={14} />}
              rightSection={
                searchQuery ? (
                  <CloseButton
                    size="xs"
                    aria-label="Wyczyść wyszukiwanie"
                    onClick={() => setSearchQuery('')}
                  />
                ) : null
              }
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.currentTarget.value)}
            />

            <Group gap="sm" align="center" justify="space-between" wrap="wrap">
              <Select
                size="xs"
                placeholder="Wszystkie kategorie"
                clearable
                w={185}
                value={categoryFilter}
                onChange={(v) => setCategoryFilter((v as MeetingCategory | null) || null)}
                data={MEETING_CATEGORY_LIST.map((c) => ({ value: c.value, label: c.label }))}
              />

              {hasHome && (
                <Switch
                  size="xs"
                  color="teal"
                  checked={onlyWithinMyRadius}
                  onChange={(e) => setOnlyWithinMyRadius(e.currentTarget.checked)}
                  label={`Tylko w moim promieniu (${user.notificationRadiusKm} km)`}
                />
              )}

              {user && (
                <Switch
                  size="xs"
                  color="gray"
                  checked={showRejected}
                  onChange={(e) => setShowRejected(e.currentTarget.checked)}
                  label="Pokaż odrzucone"
                />
              )}
            </Group>

            <ScrollArea style={{ flex: 1 }} offsetScrollbars>
              {isLoading ? (
                <Group justify="center" py="xl">
                  <Loader color="teal" />
                </Group>
              ) : error ? (
                <Alert color="red" icon={<IconInfoCircle size={16} />}>
                  Nie udało się pobrać listy spotkań. Upewnij się, że serwer API działa.
                </Alert>
              ) : meetings.length === 0 ? (
                <Paper withBorder p="xl" radius="lg" ta="center">
                  <Text fw={600} mb={4}>
                    Brak aktywnych spotkań dla wybranych filtrów
                  </Text>
                  <Text size="sm" c="dimmed" mb="md">
                    Bądź pierwszą osobą w okolicy — zaproponuj spacer, kawę albo wyjście do parku!
                  </Text>
                  <Button component={Link} to="/meetings/new" color="teal">
                    Utwórz pierwsze spotkanie
                  </Button>
                </Paper>
              ) : (
                <Stack gap="sm" pr={4}>
                  {meetings.map((meeting) => (
                    <MeetingCard
                      key={meeting.id}
                      meeting={meeting}
                      isAuthenticated={Boolean(user)}
                      isAdmin={user?.role === 'ADMIN'}
                      isResponding={respondMutation.isPending || leaveMutation.isPending}
                      onSelect={(m) =>
                        void navigate({
                          to: '/meetings/$meetingId',
                          params: { meetingId: m.id },
                        })
                      }
                      onEdit={(id) =>
                        void navigate({
                          to: '/meetings/$meetingId/edit',
                          params: { meetingId: id },
                        })
                      }
                      onAccept={(id) => void handleRespond(id, 'ACCEPTED')}
                      onReject={(id) => void handleRespond(id, 'REJECTED')}
                      onLeave={(id) => handleLeave(id, meeting.title)}
                    />
                  ))}
                </Stack>
              )}
            </ScrollArea>
          </Stack>
        </Grid.Col>
      </Grid>
    </Stack>
  );
};
