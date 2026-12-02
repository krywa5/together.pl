import { Alert, Button, Card, Container, Group, Stack, Text, Title } from '@mantine/core';
import { IconLock } from '@tabler/icons-react';
import { Link, useNavigate } from '@tanstack/react-router';
import { notifications } from '@mantine/notifications';
import type { CreateMeetingInput } from '@together/shared';
import { useCreateMeeting, useCurrentUser } from '../api/hooks';
import { CreateMeetingForm } from '../features/meetings/CreateMeetingForm';

export function CreateMeetingPage() {
  const navigate = useNavigate();
  const { data: user, isLoading } = useCurrentUser();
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

  const handleSubmit = async (values: CreateMeetingInput) => {
    const created = await createMeeting.mutateAsync(values);
    notifications.show({
      title: 'Spotkanie opublikowane!',
      message: 'Osoby w okolicy otrzymały powiadomienie e-mail.',
      color: 'teal',
    });
    void navigate({ to: '/meetings/$meetingId', params: { meetingId: created.id } });
  };

  return (
    <Container size="md" py="sm">
      <Card padding="xl" shadow="sm">
        <Stack gap="lg">
          <div>
            <Title order={2}>Utwórz nowe spotkanie</Title>
            <Text size="sm" c="dimmed">
              Powiedz gdzie jesteś lub kiedy się wybierasz — powiadomimy chętnych w okolicy.
            </Text>
          </div>

          <CreateMeetingForm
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
}
