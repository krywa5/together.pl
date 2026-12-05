import type React from 'react';
import {
  Alert,
  Badge,
  Button,
  Card,
  Container,
  Group,
  Loader,
  Paper,
  Stack,
  Text,
  Title,
} from '@mantine/core';
import { IconCheck, IconLock, IconMailForward, IconUserCheck } from '@tabler/icons-react';
import { Link, useNavigate } from '@tanstack/react-router';
import { notifications } from '@mantine/notifications';
import type { ChangePasswordInput, UpdateProfileInput } from '@together/shared';
import {
  useBlockedUsers,
  useChangePassword,
  useCurrentUser,
  useDeleteAvatar,
  useResendVerification,
  useUnblockUser,
  useUpdateProfile,
  useUploadAvatar,
} from '../api/hooks';
import { UserAvatar } from '../components/UserAvatar';
import { AvatarSettingsSection } from '../features/profile/AvatarSettingsSection';
import { ChangePasswordForm } from '../features/profile/ChangePasswordForm';
import { ProfileSettingsForm } from '../features/profile/ProfileSettingsForm';

export const UserSettingsPage: React.FC = () => {
  const navigate = useNavigate();
  const { data: user, isLoading } = useCurrentUser();
  const { data: blockedUsers } = useBlockedUsers(Boolean(user));
  const unblockUser = useUnblockUser();
  const updateProfile = useUpdateProfile();
  const uploadAvatar = useUploadAvatar();
  const deleteAvatar = useDeleteAvatar();
  const changePassword = useChangePassword();
  const resendVerification = useResendVerification();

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
    <Container size="md" py={{ base: 'xs', sm: 'sm' }} px={{ base: 0, sm: 'md' }}>
      <Stack gap="lg">
        <div>
          <Group gap="sm" align="center">
            <Title order={2}>Ustawienia użytkownika</Title>
            {user.emailVerified ? (
              <Badge color="teal" variant="light" leftSection={<IconCheck size={12} />}>
                E-mail zweryfikowany
              </Badge>
            ) : (
              <Badge color="yellow" variant="light">
                E-mail niezweryfikowany
              </Badge>
            )}
          </Group>
          <Text size="sm" c="dimmed">
            Zarządzaj swoim awatarem, danymi wyświetlanymi przy spotkaniach i w komentarzach oraz
            hasłem do konta.
          </Text>
        </div>

        {!user.emailVerified && (
          <Alert
            color="yellow"
            variant="light"
            icon={<IconMailForward size={18} />}
            title="Potwierdź swój adres e-mail"
          >
            <Group justify="space-between" align="center" wrap="wrap">
              <Text size="sm">
                Wysłaliśmy link weryfikacyjny na <strong>{user.email}</strong>. Jeśli nie dotarł,
                wyślij go ponownie.
              </Text>
              <Button
                size="xs"
                color="teal"
                loading={resendVerification.isPending}
                onClick={async () => {
                  await resendVerification.mutateAsync();
                  notifications.show({
                    title: 'Wysłano link weryfikacyjny',
                    message: `Sprawdź skrzynkę ${user.email}.`,
                    color: 'teal',
                  });
                }}
              >
                Wyślij ponownie
              </Button>
            </Group>
          </Alert>
        )}

        <Card p={{ base: 'md', sm: 'xl' }} shadow="sm">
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

        <Card p={{ base: 'md', sm: 'xl' }} shadow="sm">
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
                bio: user.bio,
                interests: user.interests,
                age: user.age,
              }}
              onSubmit={handleProfileSubmit}
              isSubmitting={updateProfile.isPending}
              serverError={updateProfile.error?.message ?? null}
            />
          </Stack>
        </Card>

        <Card p={{ base: 'md', sm: 'xl' }} shadow="sm">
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

        <Card p={{ base: 'md', sm: 'xl' }} shadow="sm">
          <Stack gap="md">
            <div>
              <Title order={4}>Zablokowani użytkownicy</Title>
              <Text size="xs" c="dimmed">
                Nie widzisz spotkań, komentarzy ani powiadomień od zablokowanych osób — i odwrotnie.
              </Text>
            </div>
            {!blockedUsers || blockedUsers.blocks.length === 0 ? (
              <Text size="sm" c="dimmed">
                Nikogo nie blokujesz.
              </Text>
            ) : (
              <Stack gap="xs">
                {blockedUsers.blocks.map((blocked) => (
                  <Paper key={blocked.userId} withBorder p="sm" radius="md">
                    <Group justify="space-between" align="center" wrap="wrap">
                      <Group
                        gap="sm"
                        style={{ cursor: 'pointer' }}
                        onClick={() =>
                          void navigate({
                            to: '/users/$userId',
                            params: { userId: blocked.userId },
                          })
                        }
                      >
                        <UserAvatar
                          name={blocked.displayName}
                          avatarUrl={blocked.avatarUrl}
                          size="sm"
                          color="gray"
                        />
                        <Text fw={600} size="sm">
                          {blocked.displayName}
                        </Text>
                      </Group>
                      <Button
                        size="xs"
                        variant="light"
                        color="teal"
                        leftSection={<IconUserCheck size={14} />}
                        loading={unblockUser.isPending}
                        onClick={async () => {
                          await unblockUser.mutateAsync(blocked.userId);
                          notifications.show({
                            title: 'Odblokowano użytkownika',
                            message: `${blocked.displayName} został(a) usunięty(a) z listy zablokowanych.`,
                            color: 'teal',
                          });
                        }}
                      >
                        Odblokuj
                      </Button>
                    </Group>
                  </Paper>
                ))}
              </Stack>
            )}
          </Stack>
        </Card>
      </Stack>
    </Container>
  );
};
