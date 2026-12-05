import type React from 'react';
import { useState } from 'react';
import {
  Alert,
  Badge,
  Button,
  Container,
  Group,
  Loader,
  Paper,
  SegmentedControl,
  SimpleGrid,
  Stack,
  Tabs,
  Text,
  Title,
} from '@mantine/core';
import { IconCalendarCheck, IconHistory, IconLock, IconMapPinPlus } from '@tabler/icons-react';
import { Link, useNavigate } from '@tanstack/react-router';
import { notifications } from '@mantine/notifications';
import { useCurrentUser, useLeaveMeeting, useMeetings } from '../api/hooks';
import { MeetingCard } from '../components/MeetingCard';
import { showConfirmLeaveMeetingToast } from '../lib/confirmLeaveToast';

type TimeTab = 'all' | 'active' | 'archived';
type RoleFilter = 'all' | 'creator' | 'participant';

export const MyMeetingsPage: React.FC = () => {
  const navigate = useNavigate();
  const { data: user, isLoading: userLoading } = useCurrentUser();
  const [timeTab, setTimeTab] = useState<TimeTab>('all');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');

  const { data, isLoading, error } = useMeetings({
    participating: true,
    includeArchived: true,
  });
  const leaveMutation = useLeaveMeeting();

  const handleLeave = (meetingId: string, meetingTitle?: string) => {
    showConfirmLeaveMeetingToast({
      meetingId,
      meetingTitle,
      onConfirm: async () => {
        try {
          await leaveMutation.mutateAsync(meetingId);
          notifications.show({
            title: 'Wypisano ze spotkania',
            message: 'Organizator został powiadomiony e-mailem.',
            color: 'gray',
          });
        } catch (err) {
          notifications.show({
            title: 'Błąd',
            message: err instanceof Error ? err.message : 'Nie udało się wypisać.',
            color: 'red',
          });
        }
      },
    });
  };

  if (userLoading) {
    return (
      <Group justify="center" py="xl">
        <Loader color="teal" />
      </Group>
    );
  }

  if (!user) {
    return (
      <Container size="sm" py="xl">
        <Alert color="teal" icon={<IconLock size={18} />} title="Zaloguj się, aby zobaczyć swoje spotkania">
          <Stack gap="sm">
            <Text size="sm">
              W zakładce „Moje spotkania” znajdziesz wszystkie aktualne i archiwalne spotkania,
              które utworzyłeś lub w których bierzesz / brałeś udział.
            </Text>
            <Group>
              <Button component={Link} to="/login" color="teal">
                Zaloguj się
              </Button>
              <Button component={Link} to="/register" variant="light" color="teal">
                Załóż konto
              </Button>
            </Group>
          </Stack>
        </Alert>
      </Container>
    );
  }

  const allMeetings = data?.meetings ?? [];
  const activeCount = allMeetings.filter((m) => !m.isArchived).length;
  const archivedCount = allMeetings.filter((m) => m.isArchived).length;

  const filtered = allMeetings.filter((meeting) => {
    if (timeTab === 'active' && meeting.isArchived) return false;
    if (timeTab === 'archived' && !meeting.isArchived) return false;
    if (roleFilter === 'creator' && !meeting.isCreator) return false;
    if (roleFilter === 'participant' && meeting.isCreator) return false;
    return true;
  });

  return (
    <Container size="lg" py={{ base: 'xs', sm: 'sm' }} px={{ base: 0, sm: 'md' }}>
      <Stack gap="md">
        <Group justify="space-between" align="flex-end" wrap="wrap" gap="sm">
          <div>
            <Title order={2}>Moje spotkania</Title>
            <Text size="sm" c="dimmed">
              Wszystkie spotkania, które organizujesz lub w których bierzesz albo brałeś(aś) udział.
            </Text>
          </div>
          <Button
            component={Link}
            to="/meetings/new"
            color="teal"
            visibleFrom="sm"
            leftSection={<IconMapPinPlus size={16} />}
          >
            Dodaj spotkanie
          </Button>
        </Group>

        <Group justify="space-between" align="center" wrap="wrap" gap="sm">
          <Tabs
            value={timeTab}
            onChange={(val) => setTimeTab((val as TimeTab) || 'all')}
            color="teal"
            w={{ base: '100%', md: 'auto' }}
          >
            <Tabs.List style={{ overflowX: 'auto', flexWrap: 'nowrap' }}>
              <Tabs.Tab value="all" leftSection={<IconCalendarCheck size={15} />}>
                Wszystkie{' '}
                <Badge size="xs" ml={4} variant="light" color="teal">
                  {allMeetings.length}
                </Badge>
              </Tabs.Tab>
              <Tabs.Tab value="active">
                Aktualne i przyszłe{' '}
                <Badge size="xs" ml={4} variant="light" color="teal">
                  {activeCount}
                </Badge>
              </Tabs.Tab>
              <Tabs.Tab value="archived" leftSection={<IconHistory size={15} />}>
                Archiwalne{' '}
                <Badge size="xs" ml={4} variant="light" color="gray">
                  {archivedCount}
                </Badge>
              </Tabs.Tab>
            </Tabs.List>
          </Tabs>

          <SegmentedControl
            size="xs"
            color="teal"
            w={{ base: '100%', sm: 'auto' }}
            value={roleFilter}
            onChange={(v) => setRoleFilter(v as RoleFilter)}
            data={[
              { value: 'all', label: 'Wszystkie role' },
              { value: 'creator', label: 'Organizuję' },
              { value: 'participant', label: 'Uczestniczę' },
            ]}
          />
        </Group>

        {isLoading ? (
          <Group justify="center" py="xl">
            <Loader color="teal" />
          </Group>
        ) : error ? (
          <Alert color="red">Nie udało się pobrać listy Twoich spotkań.</Alert>
        ) : filtered.length === 0 ? (
          <Paper withBorder p="xl" radius="lg" ta="center">
            <Text fw={600} mb={4}>
              Brak spotkań w tej kategorii
            </Text>
            <Text size="sm" c="dimmed" mb="md">
              Dołącz do spotkania z mapy w okolicy lub utwórz własne spotkanie!
            </Text>
            <Group justify="center">
              <Button component={Link} to="/" variant="light" color="teal">
                Przeglądaj spotkania w okolicy
              </Button>
              <Button component={Link} to="/meetings/new" color="teal">
                Utwórz spotkanie
              </Button>
            </Group>
          </Paper>
        ) : (
          <SimpleGrid cols={{ base: 1, md: 2 }} spacing="md">
            {filtered.map((meeting) => (
              <MeetingCard
                key={meeting.id}
                meeting={meeting}
                isAuthenticated={true}
                isAdmin={user.role === 'ADMIN'}
                isResponding={leaveMutation.isPending}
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
                onLeave={(id) => handleLeave(id, meeting.title)}
              />
            ))}
          </SimpleGrid>
        )}
      </Stack>
    </Container>
  );
};
