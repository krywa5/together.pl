import type React from 'react';
import {
  Anchor,
  Button,
  Card,
  Container,
  Divider,
  Stack,
  Text,
  Title,
} from '@mantine/core';
import { IconBrandGoogle } from '@tabler/icons-react';
import { Link, useNavigate } from '@tanstack/react-router';
import { notifications } from '@mantine/notifications';
import type { RegisterInput } from '@together/shared';
import { resolveApiUrl } from '../api/client';
import { useGoogleOAuthStatus, useRegister } from '../api/hooks';
import { RegisterForm } from '../features/auth/RegisterForm';

export const RegisterPage: React.FC = () => {
  const navigate = useNavigate();
  const register = useRegister();
  const { data: googleStatus } = useGoogleOAuthStatus();

  const handleSubmit = async (values: RegisterInput) => {
    const res = await register.mutateAsync(values);
    notifications.show({
      title: `Cześć ${res.user.displayName}!`,
      message: 'Konto gotowe — ustaw teraz swoją okolicę i promień powiadomień.',
      color: 'teal',
    });
    void navigate({ to: '/settings' });
  };

  const googleLoginHref = resolveApiUrl('/api/v1/auth/google') ?? '/api/v1/auth/google';

  return (
    <Container size="sm" py={{ base: 'md', sm: 'xl' }} px={{ base: 0, sm: 'md' }}>
      <Card p={{ base: 'md', sm: 'xl' }} shadow="sm">
        <Stack gap="md">
          <div>
            <Title order={2}>Dołącz do together.pl</Title>
            <Text size="sm" c="dimmed">
              Załóż konto, aby tworzyć spotkania w okolicy i poznawać ludzi w realu.
            </Text>
          </div>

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
              <Divider label="lub załóż konto przez e-mail" labelPosition="center" />
            </>
          )}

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
};
