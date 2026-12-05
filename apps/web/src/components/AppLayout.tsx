import type React from 'react';
import type { ReactNode } from 'react';
import {
  Anchor,
  AppShell,
  Button,
  Container,
  Group,
  Menu,
  Text,
  UnstyledButton,
} from '@mantine/core';
import {
  IconCalendarCheck,
  IconCompass,
  IconFlag,
  IconLogout,
  IconMapPinPlus,
  IconSettings,
  IconUserCog,
  IconUsersGroup,
} from '@tabler/icons-react';
import { Link, useNavigate, useRouterState } from '@tanstack/react-router';
import { notifications } from '@mantine/notifications';
import { useCurrentUser, useLogout } from '../api/hooks';
import { AdminBadgeIcon } from './AdminBadgeIcon';
import { ColorSchemeToggle } from './ColorSchemeToggle';
import { UserAvatar } from './UserAvatar';

export const AppLayout: React.FC<{ children: ReactNode }> = ({ children }) => {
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
    <AppShell header={{ height: 68 }} footer={{ height: 44 }} padding="md">
      <AppShell.Header>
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
              </Group>
            </Group>

            <Group gap="sm">
              <ColorSchemeToggle />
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
                        {user.role === 'ADMIN' && <AdminBadgeIcon size={15} />}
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
                    {user.role === 'ADMIN' && (
                      <Menu.Item
                        color="red"
                        leftSection={<IconFlag size={15} />}
                        onClick={() => void navigate({ to: '/admin/reports' })}
                      >
                        Panel zgłoszeń (Admin)
                      </Menu.Item>
                    )}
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
                  <Button component={Link} to="/login" variant="subtle" color="gray">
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

      <AppShell.Footer>
        <Container size="xl" h="100%">
          <Group h="100%" justify="center" align="center" gap="md">
            <Text size="xs" c="dimmed">
              © by Krystian Wasilewski {new Date().getFullYear()}
            </Text>
            <Text size="xs" c="dimmed">
              ·
            </Text>
            <Anchor component={Link} to="/privacy" size="xs" c="dimmed">
              Polityka prywatności
            </Anchor>
            <Text size="xs" c="dimmed">
              ·
            </Text>
            <Anchor component={Link} to="/terms" size="xs" c="dimmed">
              Warunki korzystania
            </Anchor>
          </Group>
        </Container>
      </AppShell.Footer>
    </AppShell>
  );
};
