import type React from 'react';
import { Alert, Anchor, Button, Card, Container, PasswordInput, Stack, Text, Title } from '@mantine/core';
import { IconAlertCircle, IconKey } from '@tabler/icons-react';
import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import { notifications } from '@mantine/notifications';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { resetPasswordSchema, type ResetPasswordInput } from '@together/shared';
import { useResetPassword } from '../api/hooks';

export const ResetPasswordPage: React.FC = () => {
  const navigate = useNavigate();
  const search = useSearch({ from: '/reset-password' });
  const resetPassword = useResetPassword();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ResetPasswordInput>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: {
      token: search.token ?? '',
      newPassword: '',
      confirmPassword: '',
    },
  });

  if (!search.token) {
    return (
      <Container size="xs" py="xl">
        <Alert color="red" icon={<IconAlertCircle size={18} />} title="Brak tokenu resetu hasła">
          <Stack gap="sm">
            <Text size="sm">Link jest niekompletny. Wygeneruj nowy link do resetu hasła.</Text>
            <Button component={Link} to="/forgot-password" color="teal" size="xs">
              Poproś o nowy link
            </Button>
          </Stack>
        </Alert>
      </Container>
    );
  }

  const onSubmit = async (values: ResetPasswordInput) => {
    await resetPassword.mutateAsync(values);
    notifications.show({
      title: 'Hasło zostało zresetowane',
      message: 'Możesz się teraz zalogować nowym hasłem.',
      color: 'teal',
    });
    void navigate({ to: '/login' });
  };

  return (
    <Container size="xs" py={{ base: 'md', sm: 'xl' }} px={{ base: 0, sm: 'md' }}>
      <Card p={{ base: 'md', sm: 'xl' }} shadow="sm">
        <Stack gap="md">
          <div>
            <Title order={2}>Ustaw nowe hasło</Title>
            <Text size="sm" c="dimmed">
              Wpisz nowe hasło dla swojego konta (minimum 8 znaków).
            </Text>
          </div>

          <form onSubmit={handleSubmit(onSubmit)} noValidate>
            <Stack gap="md">
              {resetPassword.error && (
                <Alert color="red" icon={<IconAlertCircle size={16} />} variant="light">
                  {resetPassword.error.message}
                </Alert>
              )}

              <input type="hidden" {...register('token')} />

              <PasswordInput
                label="Nowe hasło"
                placeholder="Minimum 8 znaków"
                required
                error={errors.newPassword?.message}
                {...register('newPassword')}
              />

              <PasswordInput
                label="Powtórz nowe hasło"
                placeholder="Wpisz ponownie nowe hasło"
                required
                error={errors.confirmPassword?.message}
                {...register('confirmPassword')}
              />

              <Button
                type="submit"
                color="teal"
                size="md"
                loading={resetPassword.isPending}
                leftSection={<IconKey size={18} />}
                fullWidth
              >
                Zapisz nowe hasło
              </Button>
            </Stack>
          </form>

          <Text size="sm" ta="center" c="dimmed">
            <Anchor component={Link} to="/login" fw={600} c="teal.7">
              Wróć do logowania
            </Anchor>
          </Text>
        </Stack>
      </Card>
    </Container>
  );
};
