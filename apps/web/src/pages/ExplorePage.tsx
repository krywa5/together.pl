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
  SimpleGrid,
  Stack,
  Switch,
  Text,
  TextInput,
  Title,
} from '@mantine/core';
import { useDebouncedValue, useMediaQuery } from '@mantine/hooks';
import {
  IconBell,
  IconCurrentLocation,
  IconInfoCircle,
  IconList,
  IconMap,
  IconMapPinPlus,
  IconSearch,
} from '@tabler/icons-react';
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
type CompactViewMode = 'list' | 'map';

export const ExplorePage: React.FC = () => {
  const navigate = useNavigate();
  const { data: user } = useCurrentUser();
  const [filter, setFilter] = useState<FilterTab>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<MeetingCategory | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch] = useDebouncedValue(searchQuery, 250);
  const [onlyWithinMyRadius, setOnlyWithinMyRadius] = useState(false);
  const [gpsLocation, setGpsLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [locatingGps, setLocatingGps] = useState(false);
  const [flyToTarget, setFlyToTarget] = useState<[number, number] | null>(null);
  const [showRejected, setShowRejected] = useState(false);
  const [compactView, setCompactView] = useState<CompactViewMode>('list');
  const isCompactViewport = useMediaQuery('(max-width: 61.99em)', undefined, {
    getInitialValueInEffect: false,
  });

  const hasHome =
    user?.homeLat !== null && user?.homeLng !== null && user !== null && user !== undefined;

  const activeRadiusKm = user?.notificationRadiusKm ?? 15;
  const activeGeoOrigin = gpsLocation
    ? { lat: gpsLocation.lat, lng: gpsLocation.lng, radiusKm: activeRadiusKm }
    : onlyWithinMyRadius && hasHome && user.homeLat !== null && user.homeLng !== null
      ? { lat: user.homeLat, lng: user.homeLng, radiusKm: user.notificationRadiusKm }
      : null;

  const queryParams = {
    mode: (filter === 'NOW' || filter === 'SCHEDULED' ? filter : undefined) as
      | MeetingMode
      | undefined,
    category: categoryFilter ?? undefined,
    q: debouncedSearch.trim() || undefined,
    includeRejected: user && showRejected ? true : undefined,
    onlyArchived: filter === 'ARCHIVED' ? true : undefined,
    lat: activeGeoOrigin?.lat,
    lng: activeGeoOrigin?.lng,
    radiusKm: activeGeoOrigin?.radiusKm,
  };

  const handleToggleGps = () => {
    if (gpsLocation) {
      setGpsLocation(null);
      setFlyToTarget(null);
      return;
    }

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      notifications.show({
        title: 'Brak wsparcia GPS',
        message: 'Twoja przeglądarka nie obsługuje geolokalizacji.',
        color: 'yellow',
      });
      return;
    }

    setLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setGpsLocation({ lat, lng });
        setFlyToTarget([lat, lng]);
        setOnlyWithinMyRadius(false);
        setLocatingGps(false);
        notifications.show({
          title: 'Zlokalizowano (GPS)',
          message: `Pokazujemy spotkania w promieniu ${activeRadiusKm} km od Twojej bieżącej pozycji.`,
          color: 'teal',
        });
      },
      (err) => {
        setLocatingGps(false);
        notifications.show({
          title: 'Nie udało się pobrać lokalizacji',
          message:
            err.code === err.PERMISSION_DENIED
              ? 'Zezwól na dostęp do lokalizacji w ustawieniach przeglądarki lub telefonu.'
              : 'Sprawdź czy GPS jest włączony i spróbuj ponownie.',
          color: 'red',
        });
      },
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 60_000 },
    );
  };

  const { data, isLoading, error } = useMeetings(queryParams);
  const respondMutation = useRespondToMeeting();
  const leaveMutation = useLeaveMeeting();

  const meetings = data?.meetings ?? [];

  const homeLocation =
    hasHome && user.homeLat !== null && user.homeLng !== null
      ? {
          lat: user.homeLat,
          lng: user.homeLng,
          radiusKm: user.notificationRadiusKm,
        }
      : null;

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

  const filtersSection = (
    <Stack gap="xs">
      <SegmentedControl
        fullWidth
        size="xs"
        className="together-filter-segmented"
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

      <Group gap="xs" align="center" justify="space-between" wrap="wrap">
        <Select
          size="xs"
          placeholder="Wszystkie kategorie"
          clearable
          w={{ base: '100%', sm: 185 }}
          value={categoryFilter}
          onChange={(v) => setCategoryFilter((v as MeetingCategory | null) || null)}
          data={MEETING_CATEGORY_LIST.map((c) => ({ value: c.value, label: c.label }))}
        />

        <Group gap="xs" wrap="wrap">
          <Button
            size="compact-xs"
            variant={gpsLocation ? 'filled' : 'light'}
            color="blue"
            leftSection={<IconCurrentLocation size={13} />}
            loading={locatingGps}
            onClick={handleToggleGps}
          >
            {gpsLocation ? `GPS aktywny (${activeRadiusKm} km)` : 'W pobliżu (GPS)'}
          </Button>

          {hasHome && (
            <Switch
              size="xs"
              color="teal"
              checked={onlyWithinMyRadius && !gpsLocation}
              onChange={(e) => {
                setOnlyWithinMyRadius(e.currentTarget.checked);
                if (e.currentTarget.checked) {
                  setGpsLocation(null);
                }
              }}
              label={`W moim promieniu (${user.notificationRadiusKm} km)`}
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
      </Group>
    </Stack>
  );

  const renderMeetingCard = (meeting: (typeof meetings)[number]) => (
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
  );

  const emptyOrStatus = isLoading ? (
    <Group justify="center" py="xl">
      <Loader color="teal" />
    </Group>
  ) : error ? (
    <Alert color="red" icon={<IconInfoCircle size={16} />}>
      Nie udało się pobrać listy spotkań. Upewnij się, że serwer API działa.
    </Alert>
  ) : meetings.length === 0 ? (
    <Paper withBorder p={{ base: 'lg', sm: 'xl' }} radius="lg" ta="center">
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
  ) : null;

  return (
    <Stack gap="sm">
      {user && !hasHome && (
        <Alert
          color="teal"
          variant="light"
          icon={<IconBell size={18} />}
          title="Ustaw swoją lokalizację i promień powiadomień (0–100 km)"
        >
          <Group justify="space-between" align="center" wrap="wrap" gap="xs">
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

      {isCompactViewport ? (
        /* Smartfony (< 768px) & Tablety (768–992px): przełącznik Lista / Mapa bez podwójnego scrolla */
        <Stack gap="sm">
          <Group justify="space-between" align="center" wrap="wrap" gap="xs">
            <div>
              <Title order={3}>Spotkania w okolicy</Title>
              <Text size="xs" c="dimmed">
                Przeglądaj listę lub przełącz na mapę pinezek.
              </Text>
            </div>
            <SegmentedControl
              size="xs"
              color="teal"
              value={compactView}
              onChange={(v) => setCompactView(v as CompactViewMode)}
              data={[
                {
                  value: 'list',
                  label: (
                    <Group gap={5} wrap="nowrap">
                      <IconList size={14} />
                      <span>Lista ({meetings.length})</span>
                    </Group>
                  ),
                },
                {
                  value: 'map',
                  label: (
                    <Group gap={5} wrap="nowrap">
                      <IconMap size={14} />
                      <span>Mapa</span>
                    </Group>
                  ),
                },
              ]}
            />
          </Group>

          {filtersSection}

          {compactView === 'map' ? (
            <MeetingsMap
              meetings={meetings}
              homeLocation={homeLocation}
              userGpsLocation={gpsLocation}
              flyToTarget={flyToTarget}
              height="max(420px, calc(100dvh - 300px))"
              onSelectMeeting={(m) =>
                void navigate({ to: '/meetings/$meetingId', params: { meetingId: m.id } })
              }
            />
          ) : (
            emptyOrStatus ?? (
              <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="sm">
                {meetings.map(renderMeetingCard)}
              </SimpleGrid>
            )
          )}
        </Stack>
      ) : (
        /* Desktop (>= 992px): klasyczny widok dzielony Mapa 7/12 + Lista 5/12 */
        <Grid gutter="lg">
          <Grid.Col span={7}>
            <MeetingsMap
              meetings={meetings}
              homeLocation={homeLocation}
              userGpsLocation={gpsLocation}
              flyToTarget={flyToTarget}
              onSelectMeeting={(m) =>
                void navigate({ to: '/meetings/$meetingId', params: { meetingId: m.id } })
              }
            />
          </Grid.Col>

          <Grid.Col span={5}>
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

              {filtersSection}

              <ScrollArea style={{ flex: 1 }} offsetScrollbars>
                {emptyOrStatus ?? (
                  <Stack gap="sm" pr={4}>
                    {meetings.map(renderMeetingCard)}
                  </Stack>
                )}
              </ScrollArea>
            </Stack>
          </Grid.Col>
        </Grid>
      )}
    </Stack>
  );
};
