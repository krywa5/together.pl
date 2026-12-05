import type React from 'react';
import { Alert, Button, Card, Container, Group, Loader, Stack, Text, Title } from '@mantine/core';
import { IconLock } from '@tabler/icons-react';
import { Link } from '@tanstack/react-router';
import { notifications } from '@mantine/notifications';
import type { UpdateSettingsInput } from '@together/shared';
import { useCurrentUser, useUpdateSettings } from '../api/hooks';
import { NotificationSettingsForm } from '../features/settings/NotificationSettingsForm';
import { PushNotificationsCard } from '../features/settings/PushNotificationsCard';

export const SettingsPage: React.FC = () => {
  const { data: user, isLoading } = useCurrentUser();
  const updateSettings = useUpdateSettings();

  if (isLoading) {
    return (
      <Group justify="center" py="xl">
        <Loader color="teal" />
      </Group>
    );
  }

  if (!user) {
    return (
      <Container size="sm" py="xl">
        <Alert color="teal" icon={<IconLock size={18} />} title="Zaloguj się, aby zmienić ustawienia">
          <Button component={Link} to="/login" color="teal" mt="sm">
            Przejdź do logowania
          </Button>
        </Alert>
      </Container>
    );
  }

  const handleSubmit = async (values: UpdateSettingsInput) => {
    await updateSettings.mutateAsync(values);
    notifications.show({
      title: 'Zapisano ustawienia',
      message: values.notificationsEnabled
        ? `Powiadomienia e-mail włączone (promień: ${values.notificationRadiusKm} km).`
        : 'Powiadomienia e-mail zostały wyłączone.',
      color: 'teal',
    });
  };

  return (
    <Container size="md" py={{ base: 'xs', sm: 'sm' }} px={{ base: 0, sm: 'md' }}>
      <Stack gap="md">
        <PushNotificationsCard />

        <Card p={{ base: 'md', sm: 'xl' }} shadow="sm">
          <Stack gap="lg">
            <div>
              <Title order={2}>Ustawienia powiadomień</Title>
              <Text size="sm" c="dimmed">
                Zdecyduj, czy chcesz otrzymywać powiadomienia e-mail i Push o nowych spotkaniach w
                okolicy oraz określ promień (0–100 km) wokół swojej lokalizacji.
              </Text>
            </div>

            <NotificationSettingsForm
              key={user.id}
              initialValues={{
                notificationsEnabled: user.notificationsEnabled,
                commentNotificationsEnabled: user.commentNotificationsEnabled,
                notificationRadiusKm: user.notificationRadiusKm,
                notificationCategories: user.notificationCategories,
                homeLat: user.homeLat,
                homeLng: user.homeLng,
                homeLocationLabel: user.homeLocationLabel,
              }}
              onSubmit={handleSubmit}
              isSubmitting={updateSettings.isPending}
              serverError={updateSettings.error?.message ?? null}
            />
          </Stack>
        </Card>
      </Stack>
    </Container>
  );
};
