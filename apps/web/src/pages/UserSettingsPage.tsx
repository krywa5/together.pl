import { Alert, Button, Card, Container, Group, Loader, Stack, Text, Title } from '@mantine/core';
import { IconLock } from '@tabler/icons-react';
import { Link } from '@tanstack/react-router';
import { notifications } from '@mantine/notifications';
import type { ChangePasswordInput, UpdateProfileInput } from '@together/shared';
import {
  useChangePassword,
  useCurrentUser,
  useDeleteAvatar,
  useUpdateProfile,
  useUploadAvatar,
} from '../api/hooks';
import { AvatarSettingsSection } from '../features/profile/AvatarSettingsSection';
import { ChangePasswordForm } from '../features/profile/ChangePasswordForm';
import { ProfileSettingsForm } from '../features/profile/ProfileSettingsForm';

export function UserSettingsPage() {
  const { data: user, isLoading } = useCurrentUser();
  const updateProfile = useUpdateProfile();
  const uploadAvatar = useUploadAvatar();
  const deleteAvatar = useDeleteAvatar();
  const changePassword = useChangePassword();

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
        <Alert
          color="teal"
          icon={<IconLock size={18} />}
          title="Zaloguj się, aby otworzyć ustawienia użytkownika"
        >
          <Button component={Link} to="/login" color="teal" mt="sm">
            Przejdź do logowania
          </Button>
        </Alert>
      </Container>
    );
  }

  const handleProfileSubmit = async (values: UpdateProfileInput) => {
    const updated = await updateProfile.mutateAsync(values);
    notifications.show({
      title: 'Zapisano dane profilu',
      message: `Twoja nazwa wyświetlana: ${updated.displayName}`,
      color: 'teal',
    });
  };

  const handleAvatarUpload = async (dataUrl: string) => {
    await uploadAvatar.mutateAsync(dataUrl);
    notifications.show({
      title: 'Zaktualizowano awatar',
      message: 'Twój nowy awatar jest już widoczny w aplikacji.',
      color: 'teal',
    });
  };

  const handleAvatarDelete = async () => {
    await deleteAvatar.mutateAsync(undefined);
    notifications.show({
      title: 'Usunięto awatar',
      message: 'Przywróciliśmy domyślne inicjały.',
      color: 'gray',
    });
  };

  const handlePasswordSubmit = async (values: ChangePasswordInput) => {
    await changePassword.mutateAsync(values);
    notifications.show({
      title: 'Hasło zostało zmienione',
      message: 'Od teraz możesz logować się nowym hasłem.',
      color: 'teal',
    });
  };

  return (
    <Container size="md" py="sm">
      <Stack gap="lg">
        <div>
          <Title order={2}>Ustawienia użytkownika</Title>
          <Text size="sm" c="dimmed">
            Zarządzaj swoim awatarem, danymi wyświetlanymi przy spotkaniach i w komentarzach oraz
            hasłem do konta.
          </Text>
        </div>

        <Card padding="xl" shadow="sm">
          <Stack gap="md">
            <Title order={4}>Awatar</Title>
            <AvatarSettingsSection
              displayName={user.displayName}
              email={user.email}
              avatarUrl={user.avatarUrl}
              onUpload={handleAvatarUpload}
              onDelete={handleAvatarDelete}
              isUploading={uploadAvatar.isPending}
              isDeleting={deleteAvatar.isPending}
              serverError={uploadAvatar.error?.message ?? deleteAvatar.error?.message ?? null}
            />
          </Stack>
        </Card>

        <Card padding="xl" shadow="sm">
          <Stack gap="md">
            <div>
              <Title order={4}>Dane osobowe i nazwa wyświetlana</Title>
              <Text size="xs" c="dimmed">
                Twoja nazwa pojawi się przy tworzonych spotkaniach, na listach uczestników oraz przy
                komentarzach.
              </Text>
            </div>
            <ProfileSettingsForm
              key={`${user.id}-${user.firstName}-${user.lastName}-${user.nickname ?? ''}-${user.displayNameMode}`}
              email={user.email}
              initialValues={{
                firstName: user.firstName,
                lastName: user.lastName,
                nickname: user.nickname,
                displayNameMode: user.displayNameMode,
              }}
              onSubmit={handleProfileSubmit}
              isSubmitting={updateProfile.isPending}
              serverError={updateProfile.error?.message ?? null}
            />
          </Stack>
        </Card>

        <Card padding="xl" shadow="sm">
          <Stack gap="md">
            <div>
              <Title order={4}>Zmiana hasła</Title>
              <Text size="xs" c="dimmed">
                Dla bezpieczeństwa podaj swoje obecne hasło, a następnie wpisz nowe (minimum 8
                znaków).
              </Text>
            </div>
            <ChangePasswordForm
              onSubmit={handlePasswordSubmit}
              isSubmitting={changePassword.isPending}
              serverError={changePassword.error?.message ?? null}
            />
          </Stack>
        </Card>
      </Stack>
    </Container>
  );
}
