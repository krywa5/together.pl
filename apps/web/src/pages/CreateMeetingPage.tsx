import type React from 'react';
import {
  Alert,
  Button,
  Card,
  Container,
  Group,
  Loader,
  Stack,
  Text,
  Title,
} from '@mantine/core';
import { IconCopy, IconLock, IconMailExclamation } from '@tabler/icons-react';
import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import { notifications } from '@mantine/notifications';
import type { CreateMeetingInput } from '@together/shared';
import { useCreateMeeting, useCurrentUser, useMeetingDetails } from '../api/hooks';
import { CreateMeetingForm } from '../features/meetings/CreateMeetingForm';

export const CreateMeetingPage: React.FC = () => {
  const navigate = useNavigate();
  const { from } = useSearch({ from: '/meetings/new' });
  const { data: user, isLoading } = useCurrentUser();
  const { data: template, isLoading: templateLoading } = useMeetingDetails(from ?? '');
  const createMeeting = useCreateMeeting();

  if (!isLoading && !user) {
    return (
      <Container size="sm" py="xl">
        <Alert color="teal" icon={<IconLock size={18} />} title="Wymagane konto w together.pl">
          <Stack gap="sm">
            <Text size="sm">
              Aby utworzyć spotkanie i powiadomić osoby w okolicy, musisz być zalogowany.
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

  if (from && templateLoading) {
    return (
      <Group justify="center" py="xl">
        <Loader color="teal" />
      </Group>
    );
  }

  const handleSubmit = async (values: CreateMeetingInput) => {
    const created = await createMeeting.mutateAsync(values);
    notifications.show({
      title: 'Spotkanie opublikowane!',
      message:
        user?.emailVerified || user?.role === 'ADMIN'
          ? 'Osoby w okolicy otrzymały powiadomienie e-mail.'
          : 'Spotkanie jest już widoczne na mapie. Potwierdź swój adres e-mail w ustawieniach, aby wysyłać powiadomienia do osób w okolicy.',
      color: 'teal',
    });
    void navigate({ to: '/meetings/$meetingId', params: { meetingId: created.id } });
  };

  const initialValues: Partial<CreateMeetingInput> | undefined = template
    ? {
        title: template.title,
        description: template.description,
        mode: template.mode,
        category: template.category,
        startsAt: null,
        durationMinutes: template.durationMinutes,
        lat: template.lat,
        lng: template.lng,
        locationName: template.locationName,
        maxParticipants: template.maxParticipants,
        ageMin: template.ageMin,
        ageMax: template.ageMax,
      }
    : undefined;

  return (
    <Container size="md" py={{ base: 'xs', sm: 'sm' }} px={{ base: 0, sm: 'md' }}>
      <Card p={{ base: 'md', sm: 'xl' }} shadow="sm">
        <Stack gap="lg">
          <div>
            <Title order={2}>
              {template ? 'Utwórz podobne spotkanie' : 'Utwórz nowe spotkanie'}
            </Title>
            <Text size="sm" c="dimmed">
              Powiedz gdzie jesteś lub kiedy się wybierasz — powiadomimy chętnych w okolicy.
            </Text>
          </div>

          {user && !user.emailVerified && user.role !== 'ADMIN' && (
            <Alert
              color="yellow"
              variant="light"
              icon={<IconMailExclamation size={16} />}
              title="Niezweryfikowany adres e-mail"
            >
              <Group justify="space-between" align="center" wrap="wrap">
                <Text size="sm">
                  Spotkanie pojawi się na mapie, ale powiadomienia e-mail do osób w okolicy
                  wysyłamy dopiero po potwierdzeniu adresu e-mail.
                </Text>
                <Button component={Link} to="/profile" size="xs" variant="light" color="yellow">
                  Zweryfikuj w ustawieniach
                </Button>
              </Group>
            </Alert>
          )}

          {template && (
            <Alert color="teal" variant="light" icon={<IconCopy size={16} />}>
              Wypełniliśmy formularz na podstawie spotkania <strong>„{template.title}”</strong>.
              {template.mode === 'SCHEDULED'
                ? ' Wybierz nowy termin i wprowadź ewentualne poprawki.'
                : ' Możesz od razu opublikować lub dostosować szczegóły.'}
            </Alert>
          )}

          <CreateMeetingForm
            key={template ? `from-${template.id}` : 'new'}
            initialValues={initialValues}
            defaultLocation={
              user && user.homeLat !== null && user.homeLng !== null
                ? {
                    lat: user.homeLat,
                    lng: user.homeLng,
                    label: user.homeLocationLabel ?? undefined,
                  }
                : null
            }
            onSubmit={handleSubmit}
            isSubmitting={createMeeting.isPending}
            serverError={createMeeting.error?.message ?? null}
          />
        </Stack>
      </Card>
    </Container>
  );
};
