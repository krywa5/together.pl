import type React from 'react';
import type { ReactNode } from 'react';
import {
  Anchor,
  AppShell,
  Box,
  Button,
  Container,
  Divider,
  Group,
  Menu,
  Text,
  UnstyledButton,
} from '@mantine/core';
import {
  IconCalendarCheck,
  IconCompass,
  IconDownload,
  IconFlag,
  IconLogin,
  IconLogout,
  IconMapPinPlus,
  IconSettings,
  IconUserCog,
  IconUsersGroup,
} from '@tabler/icons-react';
import { Link, useNavigate, useRouterState } from '@tanstack/react-router';
import { notifications } from '@mantine/notifications';
import { useCurrentUser, useLogout } from '../api/hooks';
import { usePwaInstall } from '../lib/pwa';
import { AdminBadgeIcon } from './AdminBadgeIcon';
import { ColorSchemeToggle } from './ColorSchemeToggle';
import { PwaInstallBanner } from './PwaInstallBanner';
import { UserAvatar } from './UserAvatar';

export const AppLayout: React.FC<{ children: ReactNode }> = ({ children }) => {
  const { data: user } = useCurrentUser();
  const logout = useLogout();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { canInstallNative, promptInstall } = usePwaInstall();

  const handleLogout = async () => {
    await logout.mutateAsync();
    notifications.show({
      title: 'Wylogowano',
      message: 'Do zobaczenia wkrótce na together.pl!',
      color: 'teal',
    });
    void navigate({ to: '/' });
  };

  const isExplore = pathname === '/';
  const isMyMeetings = pathname === '/my-meetings';
  const isNewMeeting = pathname === '/meetings/new';
  const isAccount =
    pathname === '/profile' ||
    pathname === '/settings' ||
    pathname === '/admin/reports' ||
    pathname === '/login' ||
    pathname === '/register';

  const year = new Date().getFullYear();

  return (
    <AppShell
      header={{ height: { base: 56, sm: 68 } }}
      footer={{ height: { base: 0, sm: 44 } }}
      padding={{ base: 'xs', sm: 'md' }}
    >
      <AppShell.Header>
        <Container size="xl" h="100%" px={{ base: 'sm', sm: 'md' }}>
          <Group h="100%" justify="space-between" wrap="nowrap" gap="xs">
            <Group gap="lg" wrap="nowrap" style={{ minWidth: 0 }}>
              <UnstyledButton component={Link} to="/">
                <Group gap={7} wrap="nowrap">
                  <IconUsersGroup size={26} color="var(--mantine-color-teal-6)" />
                  <Text fw={800} size="lg" style={{ letterSpacing: '-0.03em' }}>
                    together<Text span c="teal.6" inherit>.pl</Text>
                  </Text>
                </Group>
              </UnstyledButton>

              {/* Desktop & Tablet top navigation (hidden on phones where Bottom Tab Bar is used) */}
              <Group gap={6} visibleFrom="sm" wrap="nowrap">
                <Button
                  component={Link}
                  to="/"
                  size="sm"
                  px={{ sm: 'xs', md: 'sm' }}
                  variant={isExplore ? 'light' : 'subtle'}
                  color="teal"
                  leftSection={<IconCompass size={17} />}
                >
                  Spotkania
                </Button>
                {user && (
                  <Button
                    component={Link}
                    to="/my-meetings"
                    size="sm"
                    px={{ sm: 'xs', md: 'sm' }}
                    variant={isMyMeetings ? 'light' : 'subtle'}
                    color="teal"
                    leftSection={<IconCalendarCheck size={17} />}
                  >
                    Moje spotkania
                  </Button>
                )}
                <Button
                  component={Link}
                  to="/meetings/new"
                  size="sm"
                  px={{ sm: 'xs', md: 'sm' }}
                  variant={isNewMeeting ? 'filled' : 'light'}
                  color="teal"
                  leftSection={<IconMapPinPlus size={17} />}
                >
                  Dodaj spotkanie
                </Button>
              </Group>
            </Group>

            <Group gap="xs" wrap="nowrap">
              <ColorSchemeToggle />
              {user ? (
                <Menu shadow="md" width={230} position="bottom-end">
                  <Menu.Target>
                    <UnstyledButton aria-label="Menu użytkownika">
                      <Group gap="xs" wrap="nowrap">
                        <UserAvatar
                          name={user.displayName}
                          avatarUrl={user.avatarUrl}
                          color="teal"
                          size="sm"
                        />
                        <Text size="sm" fw={600} visibleFrom="md" lineClamp={1} maw={160}>
                          {user.displayName}
                        </Text>
                        {user.role === 'ADMIN' && <AdminBadgeIcon size={15} />}
                      </Group>
                    </UnstyledButton>
                  </Menu.Target>
                  <Menu.Dropdown>
                    <Menu.Label>{user.displayName} · {user.email}</Menu.Label>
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
                    {canInstallNative && (
                      <Menu.Item
                        color="teal"
                        leftSection={<IconDownload size={15} />}
                        onClick={() => void promptInstall()}
                      >
                        Zainstaluj aplikację
                      </Menu.Item>
                    )}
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
                  <Button
                    component={Link}
                    to="/login"
                    variant="subtle"
                    color="gray"
                    size="xs"
                    visibleFrom="sm"
                  >
                    Zaloguj się
                  </Button>
                  <Button
                    component={Link}
                    to="/register"
                    color="teal"
                    size="xs"
                    visibleFrom="sm"
                  >
                    Załóż konto
                  </Button>
                  <Button
                    component={Link}
                    to="/login"
                    color="teal"
                    variant="light"
                    size="xs"
                    hiddenFrom="sm"
                    leftSection={<IconLogin size={15} />}
                  >
                    Zaloguj
                  </Button>
                </>
              )}
            </Group>
          </Group>
        </Container>
      </AppShell.Header>

      <AppShell.Main className="together-main-content">
        <Container size="xl" px={{ base: 2, sm: 'md' }}>
          <PwaInstallBanner />
          {children}

          {/* Mobile inline footer placed naturally above Bottom Tab Bar */}
          <Box hiddenFrom="sm" mt="xl" pt="sm">
            <Divider mb="sm" />
            <Group justify="center" gap="xs" wrap="wrap">
              <Text size="xs" c="dimmed">
                © by Krystian Wasilewski {year}
              </Text>
              <Text size="xs" c="dimmed">
                ·
              </Text>
              <Anchor component={Link} to="/privacy" size="xs" c="dimmed">
                Prywatność
              </Anchor>
              <Text size="xs" c="dimmed">
                ·
              </Text>
              <Anchor component={Link} to="/terms" size="xs" c="dimmed">
                Regulamin
              </Anchor>
            </Group>
          </Box>
        </Container>
      </AppShell.Main>

      {/* Desktop & Tablet fixed footer */}
      <AppShell.Footer visibleFrom="sm">
        <Container size="xl" h="100%">
          <Group h="100%" justify="center" align="center" gap="md">
            <Text size="xs" c="dimmed">
              © by Krystian Wasilewski {year}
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

      {/* Mobile Bottom Tab Bar (< 768px) */}
      <Box component="nav" aria-label="Nawigacja mobilna" className="together-mobile-nav" hiddenFrom="sm">
        <Group gap={0} wrap="nowrap" h={58}>
          <Link
            to="/"
            className={`together-mobile-nav__item${isExplore ? ' together-mobile-nav__item--active' : ''}`}
          >
            <IconCompass size={21} />
            <Text size="10px" fw={isExplore ? 700 : 500} lh={1.2}>
              Odkrywaj
            </Text>
          </Link>

          <Link
            to="/my-meetings"
            className={`together-mobile-nav__item${isMyMeetings ? ' together-mobile-nav__item--active' : ''}`}
          >
            <IconCalendarCheck size={21} />
            <Text size="10px" fw={isMyMeetings ? 700 : 500} lh={1.2}>
              Moje
            </Text>
          </Link>

          <Link
            to="/meetings/new"
            className={`together-mobile-nav__item${isNewMeeting ? ' together-mobile-nav__item--active' : ''}`}
          >
            <span className="together-mobile-nav__add">
              <IconMapPinPlus size={17} />
            </span>
            <Text size="10px" fw={700} lh={1.2} className="together-mobile-nav__add-label">
              Dodaj
            </Text>
          </Link>

          <Link
            to={user ? '/profile' : '/login'}
            className={`together-mobile-nav__item${isAccount ? ' together-mobile-nav__item--active' : ''}`}
          >
            {user ? <IconUserCog size={21} /> : <IconLogin size={21} />}
            <Text size="10px" fw={isAccount ? 700 : 500} lh={1.2}>
              {user ? 'Profil' : 'Zaloguj'}
            </Text>
          </Link>
        </Group>
      </Box>
    </AppShell>
  );
};
