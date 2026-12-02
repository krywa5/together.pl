import type { ReactNode } from 'react';
import {
  AppShell,
  Badge,
  Button,
  Container,
  Group,
  Menu,
  Text,
  UnstyledButton,
} from '@mantine/core';
import {
  IconBell,
  IconCalendarCheck,
  IconCompass,
  IconLogout,
  IconMapPinPlus,
  IconSettings,
  IconUserCog,
  IconUsersGroup,
} from '@tabler/icons-react';
import { Link, useNavigate, useRouterState } from '@tanstack/react-router';
import { notifications } from '@mantine/notifications';
import { useCurrentUser, useLogout } from '../api/hooks';
import { UserAvatar } from './UserAvatar';

export function AppLayout({ children }: { children: ReactNode }) {
  const { data: user } = useCurrentUser();
  const logout = useLogout();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  const handleLogout = async () => {
    await logout.mutateAsync();
    notifications.show({
      title: 'Wylogowano',
      message: 'Do zobaczenia wkrótce na together.pl!',
      color: 'teal',
    });
    void navigate({ to: '/' });
  };

  return (
    <AppShell header={{ height: 68 }} padding="md">
      <AppShell.Header
        style={{
          borderBottom: '1px solid var(--mantine-color-gray-2)',
          backgroundColor: '#ffffff',
        }}
      >
        <Container size="xl" h="100%">
          <Group h="100%" justify="space-between">
            <Group gap="xl">
              <UnstyledButton component={Link} to="/">
                <Group gap={8}>
                  <IconUsersGroup size={28} color="var(--mantine-color-teal-6)" />
                  <Text
                    fw={800}
                    size="xl"
                    style={{ letterSpacing: '-0.03em' }}
                    c="dark.8"
                  >
                    together<Text span c="teal.6" inherit>.pl</Text>
                  </Text>
                </Group>
              </UnstyledButton>

              <Group gap="xs">
                <Button
                  component={Link}
                  to="/"
                  variant={pathname === '/' ? 'light' : 'subtle'}
                  color="teal"
                  leftSection={<IconCompass size={17} />}
                >
                  Spotkania w okolicy
                </Button>
                {user && (
                  <Button
                    component={Link}
                    to="/my-meetings"
                    variant={pathname === '/my-meetings' ? 'light' : 'subtle'}
                    color="teal"
                    leftSection={<IconCalendarCheck size={17} />}
                  >
                    Moje spotkania
                  </Button>
                )}
                <Button
                  component={Link}
                  to="/meetings/new"
                  variant={pathname === '/meetings/new' ? 'filled' : 'light'}
                  color="teal"
                  leftSection={<IconMapPinPlus size={17} />}
                >
                  Dodaj spotkanie
                </Button>
                {user && (
                  <Button
                    component={Link}
                    to="/settings"
                    variant={pathname === '/settings' ? 'light' : 'subtle'}
                    color="teal"
                    leftSection={<IconBell size={17} />}
                  >
                    Powiadomienia
                    <Badge size="xs" ml={6} color={user.notificationsEnabled ? 'teal' : 'gray'}>
                      {user.notificationsEnabled ? `${user.notificationRadiusKm} km` : 'wył.'}
                    </Badge>
                  </Button>
                )}
              </Group>
            </Group>

            <Group gap="sm">
              {user ? (
                <Menu shadow="md" width={230} position="bottom-end">
                  <Menu.Target>
                    <UnstyledButton>
                      <Group gap="xs">
                        <UserAvatar
                          name={user.displayName}
                          avatarUrl={user.avatarUrl}
                          color="teal"
                          size="sm"
                        />
                        <Text size="sm" fw={600}>
                          {user.displayName}
                        </Text>
                      </Group>
                    </UnstyledButton>
                  </Menu.Target>
                  <Menu.Dropdown>
                    <Menu.Label>{user.email}</Menu.Label>
                    <Menu.Item
                      leftSection={<IconUserCog size={15} />}
                      onClick={() => void navigate({ to: '/profile' })}
                    >
                      Ustawienia użytkownika
                    </Menu.Item>
                    <Menu.Item
                      leftSection={<IconSettings size={15} />}
                      onClick={() => void navigate({ to: '/settings' })}
                    >
                      Ustawienia powiadomień
                    </Menu.Item>
                    <Menu.Divider />
                    <Menu.Item
                      color="red"
                      leftSection={<IconLogout size={15} />}
                      onClick={() => void handleLogout()}
                    >
                      Wyloguj się
                    </Menu.Item>
                  </Menu.Dropdown>
                </Menu>
              ) : (
                <>
                  <Button component={Link} to="/login" variant="subtle" color="dark">
                    Zaloguj się
                  </Button>
                  <Button component={Link} to="/register" color="teal">
                    Załóż konto
                  </Button>
                </>
              )}
            </Group>
          </Group>
        </Container>
      </AppShell.Header>

      <AppShell.Main>
        <Container size="xl">{children}</Container>
      </AppShell.Main>
    </AppShell>
  );
}
