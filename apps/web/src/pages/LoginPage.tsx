import type React from 'react';
import {
  Alert,
  Anchor,
  Button,
  Card,
  Container,
  Divider,
  Stack,
  Text,
  Title,
} from '@mantine/core';
import { IconAlertCircle, IconBrandGoogle } from '@tabler/icons-react';
import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import { notifications } from '@mantine/notifications';
import type { LoginInput } from '@together/shared';
import { resolveApiUrl } from '../api/client';
import { useGoogleOAuthStatus, useLogin } from '../api/hooks';
import { LoginForm } from '../features/auth/LoginForm';

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const { oauthError } = useSearch({ from: '/login' });
  const login = useLogin();
  const { data: googleStatus } = useGoogleOAuthStatus();

  const handleSubmit = async (values: LoginInput) => {
    const res = await login.mutateAsync(values);
    notifications.show({
      title: `Witaj ponownie, ${res.user.displayName}!`,
      message: 'Sprawdź nowe spotkania w swojej okolicy.',
      color: 'teal',
    });
    void navigate({ to: '/' });
  };

  const googleLoginHref = resolveApiUrl('/api/v1/auth/google') ?? '/api/v1/auth/google';

  return (
    <Container size="xs" py={{ base: 'md', sm: 'xl' }} px={{ base: 0, sm: 'md' }}>
      <Card p={{ base: 'md', sm: 'xl' }} shadow="sm">
        <Stack gap="md">
          <div>
            <Title order={2}>Zaloguj się</Title>
            <Text size="sm" c="dimmed">
              Wejdź na swoje konto w together.pl, aby tworzyć spotkania i dołączać do innych.
            </Text>
          </div>

          {oauthError && (
            <Alert color="red" variant="light" icon={<IconAlertCircle size={16} />}>
              {oauthError === 'cancelled'
                ? 'Logowanie przez Google zostało anulowane.'
                : 'Nie udało się dokończyć logowania przez Google. Spróbuj ponownie.'}
            </Alert>
          )}

          {googleStatus?.enabled && (
            <>
              <Button
                component="a"
                href={googleLoginHref}
                variant="default"
                fullWidth
                size="md"
                leftSection={<IconBrandGoogle size={18} />}
              >
                Kontynuuj z Google
              </Button>
              <Divider label="lub e-mail i hasło" labelPosition="center" />
            </>
          )}

          <LoginForm
            onSubmit={handleSubmit}
            isSubmitting={login.isPending}
            serverError={login.error?.message ?? null}
          />

          <Text size="sm" ta="center" c="dimmed">
            <Anchor component={Link} to="/forgot-password" fw={600} c="teal.7">
              Nie pamiętasz hasła?
            </Anchor>
          </Text>

          <Text size="sm" ta="center" c="dimmed">
            Nie masz jeszcze konta?{' '}
            <Anchor component={Link} to="/register" fw={600} c="teal.7">
              Załóż darmowe konto
            </Anchor>
          </Text>
        </Stack>
      </Card>
    </Container>
  );
};
