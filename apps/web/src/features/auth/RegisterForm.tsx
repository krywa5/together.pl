import type React from 'react';
import { useEffect } from 'react';
import { Alert, Button, PasswordInput, SimpleGrid, Stack, TextInput } from '@mantine/core';
import { IconAlertCircle, IconUserPlus } from '@tabler/icons-react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
import { registerSchema, type RegisterInput } from '@together/shared';
import { DisplayNameModeSelector } from '../../components/DisplayNameModeSelector';

export interface RegisterFormProps {
  onSubmit: (values: RegisterInput) => void | Promise<void>;
  isSubmitting?: boolean;
  serverError?: string | null;
}

export const RegisterForm: React.FC<RegisterFormProps> = ({
  onSubmit,
  isSubmitting = false,
  serverError = null,
}) => {
  const {
    register,
    control,
    watch,
    setValue,
    handleSubmit,
    formState: { errors },
  } = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      firstName: '',
      lastName: '',
      nickname: '',
      displayNameMode: 'FULL_NAME',
      email: '',
      password: '',
    },
  });

  const firstName = watch('firstName');
  const lastName = watch('lastName');
  const nickname = watch('nickname') ?? '';
  const displayNameMode = watch('displayNameMode');

  useEffect(() => {
    if (
      !nickname.trim() &&
      (displayNameMode === 'NICKNAME' || displayNameMode === 'FIRST_NAME_AND_NICKNAME')
    ) {
      setValue('displayNameMode', 'FULL_NAME', { shouldValidate: true });
    }
  }, [nickname, displayNameMode, setValue]);

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <Stack gap="md">
        {serverError && (
          <Alert color="red" icon={<IconAlertCircle size={16} />} variant="light">
            {serverError}
          </Alert>
        )}

        <SimpleGrid cols={{ base: 1, xs: 2 }} spacing="sm">
          <TextInput
            label="Imię"
            placeholder="np. Krystian"
            required
            error={errors.firstName?.message}
            {...register('firstName')}
          />

          <TextInput
            label="Nazwisko"
            placeholder="np. Kowalski"
            required
            error={errors.lastName?.message}
            {...register('lastName')}
          />
        </SimpleGrid>

        <Controller
          name="nickname"
          control={control}
          render={({ field }) => (
            <TextInput
              label="Pseudonim (opcjonalnie)"
              placeholder="np. Krisu"
              description="Podanie pseudonimu odblokowuje wybór sposobu wyświetlania nazwy."
              value={field.value ?? ''}
              onChange={(e) => field.onChange(e.currentTarget.value)}
              error={errors.nickname?.message}
            />
          )}
        />

        <Controller
          name="displayNameMode"
          control={control}
          render={({ field }) => (
            <DisplayNameModeSelector
              firstName={firstName}
              lastName={lastName}
              nickname={nickname}
              value={field.value ?? 'FULL_NAME'}
              onChange={field.onChange}
              error={errors.displayNameMode?.message}
            />
          )}
        />

        <TextInput
          label="Adres e-mail"
          placeholder="krystian@example.com"
          type="email"
          description="Na ten adres będziemy wysyłać powiadomienia o spotkaniach w okolicy."
          required
          error={errors.email?.message}
          {...register('email')}
        />

        <PasswordInput
          label="Hasło"
          placeholder="Minimum 8 znaków"
          required
          error={errors.password?.message}
          {...register('password')}
        />

        <Button
          type="submit"
          color="teal"
          size="md"
          loading={isSubmitting}
          leftSection={<IconUserPlus size={18} />}
          fullWidth
        >
          Załóż konto w together.pl
        </Button>
      </Stack>
    </form>
  );
};
