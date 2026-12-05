import { Anchor, Card, Container, Stack, Text, Title } from '@mantine/core';
import { Link, useNavigate } from '@tanstack/react-router';
import { notifications } from '@mantine/notifications';
import type { LoginInput } from '@together/shared';
import { useLogin } from '../api/hooks';
import { LoginForm } from '../features/auth/LoginForm';

export function LoginPage() {
  const navigate = useNavigate();
  const login = useLogin();

  const handleSubmit = async (values: LoginInput) => {
    const res = await login.mutateAsync(values);
    notifications.show({
      title: `Witaj ponownie, ${res.user.displayName}!`,
      message: 'Sprawdź nowe spotkania w swojej okolicy.',
      color: 'teal',
    });
    void navigate({ to: '/' });
  };

  return (
    <Container size="xs" py="xl">
      <Card padding="xl" shadow="sm">
        <Stack gap="md">
          <div>
            <Title order={2}>Zaloguj się</Title>
            <Text size="sm" c="dimmed">
              Wejdź na swoje konto w together.pl, aby tworzyć spotkania i dołączać do innych.
            </Text>
          </div>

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
}
