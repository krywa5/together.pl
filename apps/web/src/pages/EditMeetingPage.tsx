import type React from 'react';
import { Alert, Button, Card, Container, Group, Loader, Stack, Text, Title } from '@mantine/core';
import { IconArrowLeft, IconLock } from '@tabler/icons-react';
import { Link, useNavigate, useParams } from '@tanstack/react-router';
import { notifications } from '@mantine/notifications';
import type { UpdateMeetingInput } from '@together/shared';
import { useCurrentUser, useMeetingDetails, useUpdateMeeting } from '../api/hooks';
import { CreateMeetingForm } from '../features/meetings/CreateMeetingForm';

export const EditMeetingPage: React.FC = () => {
  const { meetingId } = useParams({ from: '/meetings/$meetingId/edit' });
  const navigate = useNavigate();
  const { data: user, isLoading: userLoading } = useCurrentUser();
  const { data: meeting, isLoading: meetingLoading, error } = useMeetingDetails(meetingId);
  const updateMeeting = useUpdateMeeting();

  if (userLoading || meetingLoading) {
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
          To spotkanie nie istnieje lub link jest nieprawidłowy.
        </Alert>
      </Container>
    );
  }

  if (!user || (!meeting.isCreator && user.role !== 'ADMIN')) {
    return (
      <Container size="sm" py="xl">
        <Alert color="red" icon={<IconLock size={18} />} title="Brak uprawnień do edycji">
          <Stack gap="sm">
            <Text size="sm">Tylko twórca spotkania lub administrator może edytować jego szczegóły.</Text>
            <Button
              variant="light"
              color="teal"
              onClick={() =>
                void navigate({
                  to: '/meetings/$meetingId',
                  params: { meetingId: meeting.id },
                })
              }
            >
              Wróć do spotkania
            </Button>
          </Stack>
        </Alert>
      </Container>
    );
  }

  if (meeting.status === 'CANCELLED') {
    return (
      <Container size="sm" py="xl">
        <Alert color="gray" title="Spotkanie zostało anulowane">
          <Stack gap="sm">
            <Text size="sm">Anulowanego spotkania nie można już edytować.</Text>
            <Button component={Link} to="/" variant="light" color="teal">
              Wróć do listy spotkań
            </Button>
          </Stack>
        </Alert>
      </Container>
    );
  }

  const handleSubmit = async (values: UpdateMeetingInput) => {
    await updateMeeting.mutateAsync({ id: meeting.id, input: values });
    notifications.show({
      title: 'Zapisano zmiany!',
      message:
        meeting.acceptedCount > 0
          ? 'Zapisani uczestnicy otrzymali powiadomienie e-mail o aktualizacji.'
          : 'Szczegóły spotkania zostały zaktualizowane.',
      color: 'teal',
    });
    void navigate({ to: '/meetings/$meetingId', params: { meetingId: meeting.id } });
  };

  return (
    <Container size="md" py={{ base: 'xs', sm: 'sm' }} px={{ base: 0, sm: 'md' }}>
      <Stack gap="md">
        <Group>
          <Button
            variant="subtle"
            color="gray"
            leftSection={<IconArrowLeft size={16} />}
            onClick={() =>
              void navigate({
                to: '/meetings/$meetingId',
                params: { meetingId: meeting.id },
              })
            }
          >
            Wróć do szczegółów spotkania
          </Button>
        </Group>

        <Card p={{ base: 'md', sm: 'xl' }} shadow="sm">
          <Stack gap="lg">
            <div>
              <Title order={2}>Edytuj spotkanie</Title>
              <Text size="sm" c="dimmed">
                {meeting.acceptedCount > 0
                  ? `Po zapisaniu zmian wyślemy powiadomienie e-mail do zapisanych uczestników (${meeting.acceptedCount}).`
                  : 'Zaktualizuj tytuł, opis, godzinę, lokalizację lub limit uczestników.'}
              </Text>
            </div>

            <CreateMeetingForm
              key={meeting.id}
              isEditMode
              minParticipantsLimit={Math.max(1, meeting.acceptedCount)}
              initialValues={{
                title: meeting.title,
                description: meeting.description,
                mode: meeting.mode,
                category: meeting.category,
                startsAt: meeting.mode === 'SCHEDULED' ? meeting.startsAt : null,
                durationMinutes: meeting.durationMinutes,
                lat: meeting.lat,
                lng: meeting.lng,
                locationName: meeting.locationName,
                maxParticipants: meeting.maxParticipants,
                ageMin: meeting.ageMin,
                ageMax: meeting.ageMax,
              }}
              onSubmit={handleSubmit}
              isSubmitting={updateMeeting.isPending}
              serverError={updateMeeting.error?.message ?? null}
            />
          </Stack>
        </Card>
      </Stack>
    </Container>
  );
};
