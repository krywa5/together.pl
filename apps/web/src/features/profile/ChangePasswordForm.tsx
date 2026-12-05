import type React from 'react';
import { Alert, Button, PasswordInput, Stack } from '@mantine/core';
import { IconAlertCircle, IconKey } from '@tabler/icons-react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { changePasswordSchema, type ChangePasswordInput } from '@together/shared';

export interface ChangePasswordFormProps {
  onSubmit: (values: ChangePasswordInput) => void | Promise<void>;
  isSubmitting?: boolean;
  serverError?: string | null;
}

export const ChangePasswordForm: React.FC<ChangePasswordFormProps> = ({
  onSubmit,
  isSubmitting = false,
  serverError = null,
}) => {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ChangePasswordInput>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: {
      currentPassword: '',
      newPassword: '',
      confirmPassword: '',
    },
  });

  const handleFormSubmit = async (values: ChangePasswordInput) => {
    await onSubmit(values);
    reset();
  };

  return (
    <form onSubmit={handleSubmit(handleFormSubmit)} noValidate>
      <Stack gap="md">
        {serverError && (
          <Alert color="red" icon={<IconAlertCircle size={16} />} variant="light">
            {serverError}
          </Alert>
        )}

        <PasswordInput
          label="Obecne hasło"
          placeholder="Wpisz aktualne hasło"
          required
          error={errors.currentPassword?.message}
          {...register('currentPassword')}
        />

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
          variant="light"
          size="md"
          loading={isSubmitting}
          leftSection={<IconKey size={18} />}
        >
          Zmień hasło
        </Button>
      </Stack>
    </form>
  );
};
