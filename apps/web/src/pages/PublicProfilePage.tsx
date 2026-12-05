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
  IconCalendarEvent,
  IconCheck,
  IconHeartHandshake,
  IconUsers,
} from '@tabler/icons-react';
import { Link, useParams } from '@tanstack/react-router';
import { usePublicProfile } from '../api/hooks';
import { UserAvatar } from '../components/UserAvatar';

export function PublicProfilePage() {
  const { userId } = useParams({ from: '/users/$userId' });
  const { data: profile, isLoading, error } = usePublicProfile(userId);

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

  return (
    <Container size="sm" py="sm">
      <Stack gap="md">
        <Group>
          <Button
            component={Link}
            to="/"
            variant="subtle"
            color="gray"
            leftSection={<IconArrowLeft size={16} />}
          >
            Wróć do spotkań
          </Button>
        </Group>

        <Card padding="xl" shadow="sm">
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

            <SimpleGrid cols={3} spacing="sm">
              <Paper withBorder p="md" radius="md" ta="center">
                <IconCalendarEvent size={20} color="var(--mantine-color-teal-6)" />
                <Text fw={800} size="xl">
                  {profile.hostedCount}
                </Text>
                <Text size="xs" c="dimmed">
                  Zorganizowanych
                </Text>
              </Paper>

              <Paper withBorder p="md" radius="md" ta="center">
                <IconUsers size={20} color="var(--mantine-color-blue-6)" />
                <Text fw={800} size="xl">
                  {profile.attendedCount}
                </Text>
                <Text size="xs" c="dimmed">
                  Odwiedzonych
                </Text>
              </Paper>

              <Paper withBorder p="md" radius="md" ta="center">
                <IconHeartHandshake size={20} color="var(--mantine-color-grape-6)" />
                <Text fw={800} size="xl">
                  {profile.endorsementsCount}
                </Text>
                <Text size="xs" c="dimmed">
                  Poleceń
                </Text>
              </Paper>
            </SimpleGrid>
          </Stack>
        </Card>
      </Stack>
    </Container>
  );
}
