import { Anchor, Card, Container, Stack, Text, Title } from '@mantine/core';
import { Link, useNavigate } from '@tanstack/react-router';
import { notifications } from '@mantine/notifications';
import type { RegisterInput } from '@together/shared';
import { useRegister } from '../api/hooks';
import { RegisterForm } from '../features/auth/RegisterForm';

export function RegisterPage() {
  const navigate = useNavigate();
  const register = useRegister();

  const handleSubmit = async (values: RegisterInput) => {
    const res = await register.mutateAsync(values);
    notifications.show({
      title: `Cześć ${res.user.displayName}!`,
      message: 'Konto gotowe — ustaw teraz swoją okolicę i promień powiadomień.',
      color: 'teal',
    });
    void navigate({ to: '/settings' });
  };

  return (
    <Container size="sm" py="xl">
      <Card padding="xl" shadow="sm">
        <Stack gap="md">
          <div>
            <Title order={2}>Dołącz do together.pl</Title>
            <Text size="sm" c="dimmed">
              Załóż konto, aby tworzyć spotkania w okolicy i poznawać ludzi w realu.
            </Text>
          </div>

          <RegisterForm
            onSubmit={handleSubmit}
            isSubmitting={register.isPending}
            serverError={register.error?.message ?? null}
          />

          <Text size="sm" ta="center" c="dimmed">
            Masz już konto?{' '}
            <Anchor component={Link} to="/login" fw={600} c="teal.7">
              Zaloguj się
            </Anchor>
          </Text>
        </Stack>
      </Card>
    </Container>
  );
}
