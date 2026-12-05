import type React from 'react';
import { Alert, Button, PasswordInput, Stack, TextInput } from '@mantine/core';
import { IconAlertCircle, IconLogin } from '@tabler/icons-react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { loginSchema, type LoginInput } from '@together/shared';

export interface LoginFormProps {
  onSubmit: (values: LoginInput) => void | Promise<void>;
  isSubmitting?: boolean;
  serverError?: string | null;
}

export const LoginForm: React.FC<LoginFormProps> = ({
  onSubmit,
  isSubmitting = false,
  serverError = null,
}) => {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  });

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <Stack gap="md">
        {serverError && (
          <Alert color="red" icon={<IconAlertCircle size={16} />} variant="light">
            {serverError}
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

        <PasswordInput
          label="Hasło"
          placeholder="Twoje hasło"
          required
          error={errors.password?.message}
          {...register('password')}
        />

        <Button
          type="submit"
          color="teal"
          size="md"
          loading={isSubmitting}
          leftSection={<IconLogin size={18} />}
          fullWidth
        >
          Zaloguj się
        </Button>
      </Stack>
    </form>
  );
};
