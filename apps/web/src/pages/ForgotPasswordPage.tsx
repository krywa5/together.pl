import type React from 'react';
import { useState } from 'react';
import {
  Alert,
  Anchor,
  Button,
  Card,
  Container,
  Stack,
  Text,
  TextInput,
  Title,
} from '@mantine/core';
import { IconAlertCircle, IconCheck, IconMailForward } from '@tabler/icons-react';
import { Link } from '@tanstack/react-router';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { forgotPasswordSchema, type ForgotPasswordInput } from '@together/shared';
import { useForgotPassword } from '../api/hooks';

export const ForgotPasswordPage: React.FC = () => {
  const forgotPassword = useForgotPassword();
  const [submitted, setSubmitted] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ForgotPasswordInput>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  });

  const onSubmit = async (values: ForgotPasswordInput) => {
    await forgotPassword.mutateAsync(values);
    setSubmitted(true);
  };

  return (
    <Container size="xs" py={{ base: 'md', sm: 'xl' }} px={{ base: 0, sm: 'md' }}>
      <Card p={{ base: 'md', sm: 'xl' }} shadow="sm">
        <Stack gap="md">
          <div>
            <Title order={2}>Resetowanie hasła</Title>
            <Text size="sm" c="dimmed">
              Podaj swój adres e-mail — wyślemy Ci link do ustawienia nowego hasła.
            </Text>
          </div>

          {submitted ? (
            <Alert color="teal" icon={<IconCheck size={18} />} title="Sprawdź swoją skrzynkę">
              Jeśli konto z podanym adresem e-mail istnieje w together.pl, wysłaliśmy wiadomość z
              linkiem do resetu hasła (ważnym 1 godzinę).
            </Alert>
          ) : (
            <form onSubmit={handleSubmit(onSubmit)} noValidate>
              <Stack gap="md">
                {forgotPassword.error && (
                  <Alert color="red" icon={<IconAlertCircle size={16} />} variant="light">
                    {forgotPassword.error.message}
                  </Alert>
                )}

                <TextInput
                  label="Adres e-mail"
                  placeholder="jan@example.com"
                  type="email"
                  required
                  error={errors.email?.message}
                  {...register('email')}
                />

                <Button
                  type="submit"
                  color="teal"
                  size="md"
                  loading={forgotPassword.isPending}
                  leftSection={<IconMailForward size={18} />}
                  fullWidth
                >
                  Wyślij link do resetu hasła
                </Button>
              </Stack>
            </form>
          )}

          <Text size="sm" ta="center" c="dimmed">
            Pamiętasz hasło?{' '}
            <Anchor component={Link} to="/login" fw={600} c="teal.7">
              Wróć do logowania
            </Anchor>
          </Text>
        </Stack>
      </Card>
    </Container>
  );
};
