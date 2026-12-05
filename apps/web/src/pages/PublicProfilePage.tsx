import type React from 'react';
import { useState } from 'react';
import {
  Alert,
  Badge,
  Button,
  Card,
  Container,
  Divider,
  Group,
  Loader,
  Paper,
  SimpleGrid,
  Stack,
  Text,
  Title,
} from '@mantine/core';
import {
  IconArrowLeft,
  IconAward,
  IconBan,
  IconCalendarEvent,
  IconCheck,
  IconFlag,
  IconHeartHandshake,
  IconUserCheck,
  IconUsers,
} from '@tabler/icons-react';
import { Link, useParams } from '@tanstack/react-router';
import { notifications } from '@mantine/notifications';
import {
  useBlockedUsers,
  useBlockUser,
  useCurrentUser,
  usePublicProfile,
  useUnblockUser,
} from '../api/hooks';
import { AdminBadgeIcon } from '../components/AdminBadgeIcon';
import { ReportModal } from '../components/ReportModal';
import { UserAvatar } from '../components/UserAvatar';

export const PublicProfilePage: React.FC = () => {
  const { userId } = useParams({ from: '/users/$userId' });
  const { data: currentUser } = useCurrentUser();
  const { data: profile, isLoading, error } = usePublicProfile(userId);
  const { data: blockedUsers } = useBlockedUsers(Boolean(currentUser));
  const blockUser = useBlockUser();
  const unblockUser = useUnblockUser();
  const [reportOpen, setReportOpen] = useState(false);

  if (isLoading) {
    return (
      <Group justify="center" py="xl">
        <Loader color="teal" />
      </Group>
    );
  }

  if (error || !profile) {
    return (
      <Container size="sm" py="xl">
        <Alert color="red" title="Nie znaleziono użytkownika">
          Profil użytkownika nie istnieje lub został usunięty.
        </Alert>
      </Container>
    );
  }

  const joinedDate = new Intl.DateTimeFormat('pl-PL', {
    month: 'long',
    year: 'numeric',
  }).format(new Date(profile.createdAt));

  const isOwnProfile = currentUser?.id === profile.id;
  const isBlocked = Boolean(blockedUsers?.blocks.some((b) => b.userId === profile.id));

  const handleToggleBlock = async () => {
    try {
      if (isBlocked) {
        await unblockUser.mutateAsync(profile.id);
        notifications.show({
          title: 'Odblokowano użytkownika',
          message: `Ponownie widzisz spotkania i komentarze użytkownika ${profile.displayName}.`,
          color: 'teal',
        });
      } else {
        await blockUser.mutateAsync(profile.id);
        notifications.show({
          title: 'Zablokowano użytkownika',
          message: `Nie będziesz widzieć spotkań ani komentarzy użytkownika ${profile.displayName}.`,
          color: 'gray',
        });
      }
    } catch (err) {
      notifications.show({
        title: 'Błąd',
        message: err instanceof Error ? err.message : 'Nie udało się zmienić blokady.',
        color: 'red',
      });
    }
  };

  return (
    <Container size="sm" py={{ base: 'xs', sm: 'sm' }} px={{ base: 0, sm: 'md' }}>
      <Stack gap="md">
        <Group justify="space-between" wrap="wrap" gap="xs">
          <Button
            component={Link}
            to="/"
            variant="subtle"
            color="gray"
            leftSection={<IconArrowLeft size={16} />}
          >
            Wróć do spotkań
          </Button>

          {currentUser && !isOwnProfile && (
            <Group gap="xs">
              <Button
                variant={isBlocked ? 'light' : 'subtle'}
                color={isBlocked ? 'teal' : 'gray'}
                size="xs"
                leftSection={isBlocked ? <IconUserCheck size={14} /> : <IconBan size={14} />}
                loading={blockUser.isPending || unblockUser.isPending}
                onClick={() => void handleToggleBlock()}
              >
                {isBlocked ? 'Odblokuj' : 'Zablokuj'}
              </Button>
              <Button
                variant="subtle"
                color="red"
                size="xs"
                leftSection={<IconFlag size={14} />}
                onClick={() => setReportOpen(true)}
              >
                Zgłoś użytkownika
              </Button>
            </Group>
          )}
        </Group>

        <Card p={{ base: 'md', sm: 'xl' }} shadow="sm">
          <Stack gap="lg">
            <Group gap="lg" align="center" wrap="wrap">
              <UserAvatar
                name={profile.displayName}
                avatarUrl={profile.avatarUrl}
                size={88}
                color="teal"
              />
              <Stack gap={4} style={{ flex: 1 }}>
                <Group gap="xs" align="center">
                  <Title order={2}>{profile.displayName}</Title>
                  {profile.role === 'ADMIN' && <AdminBadgeIcon size={20} />}
                  {profile.age !== null && (
                    <Badge color="gray" variant="light" size="lg">
                      {profile.age} lat
                    </Badge>
                  )}
                </Group>
                <Text size="xs" c="dimmed">
                  W together.pl od {joinedDate}
                </Text>
                {profile.badges.length > 0 && (
                  <Group gap={6} mt={4}>
                    {profile.badges.map((badge) => (
                      <Badge
                        key={badge}
                        color="teal"
                        variant="light"
                        leftSection={
                          badge === 'Zweryfikowany e-mail' ? (
                            <IconCheck size={12} />
                          ) : (
                            <IconAward size={12} />
                          )
                        }
                      >
                        {badge}
                      </Badge>
                    ))}
                  </Group>
                )}
              </Stack>
            </Group>

            {profile.bio ? (
              <div>
                <Text fw={600} size="sm" mb={4}>
                  O mnie
                </Text>
                <Text size="sm" style={{ whiteSpace: 'pre-wrap' }}>
                  {profile.bio}
                </Text>
              </div>
            ) : (
              <Text size="sm" c="dimmed">
                Ten użytkownik nie dodał jeszcze opisu „O mnie”.
              </Text>
            )}

            {profile.interests.length > 0 && (
              <div>
                <Text fw={600} size="sm" mb={6}>
                  Zainteresowania
                </Text>
                <Group gap="xs">
                  {profile.interests.map((interest) => (
                    <Badge key={interest} variant="outline" color="teal">
                      {interest}
                    </Badge>
                  ))}
                </Group>
              </div>
            )}

            <Divider />

            <SimpleGrid cols={3} spacing={{ base: 'xs', sm: 'sm' }}>
              <Paper withBorder p={{ base: 'xs', sm: 'md' }} radius="md" ta="center">
                <IconCalendarEvent size={20} color="var(--mantine-color-teal-6)" />
                <Text fw={800} size="lg">
                  {profile.hostedCount}
                </Text>
                <Text size="xs" c="dimmed" style={{ wordBreak: 'break-word' }}>
                  Organizował(a)
                </Text>
              </Paper>

              <Paper withBorder p={{ base: 'xs', sm: 'md' }} radius="md" ta="center">
                <IconUsers size={20} color="var(--mantine-color-blue-6)" />
                <Text fw={800} size="lg">
                  {profile.attendedCount}
                </Text>
                <Text size="xs" c="dimmed">
                  Odwiedzone
                </Text>
              </Paper>

              <Paper withBorder p={{ base: 'xs', sm: 'md' }} radius="md" ta="center">
                <IconHeartHandshake size={20} color="var(--mantine-color-grape-6)" />
                <Text fw={800} size="lg">
                  {profile.endorsementsCount}
                </Text>
                <Text size="xs" c="dimmed">
                  Polecenia
                </Text>
              </Paper>
            </SimpleGrid>
          </Stack>
        </Card>
      </Stack>

      <ReportModal
        opened={reportOpen}
        onClose={() => setReportOpen(false)}
        targetType="USER"
        targetId={profile.id}
        targetLabel={profile.displayName}
      />
    </Container>
  );
};
