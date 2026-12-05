import type React from 'react';
import { useEffect } from 'react';
import {
  Alert,
  Button,
  NumberInput,
  SimpleGrid,
  Stack,
  TagsInput,
  Textarea,
  TextInput,
} from '@mantine/core';
import { IconAlertCircle, IconDeviceFloppy, IconLock } from '@tabler/icons-react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
import {
  updateProfileSchema,
  type DisplayNameMode,
  type UpdateProfileInput,
} from '@together/shared';
import { DisplayNameModeSelector } from '../../components/DisplayNameModeSelector';

export interface ProfileSettingsFormProps {
  email: string;
  initialValues: {
    firstName: string;
    lastName: string;
    nickname: string | null;
    displayNameMode: DisplayNameMode;
    bio?: string;
    interests?: string[];
    age?: number | null;
  };
  onSubmit: (values: UpdateProfileInput) => void | Promise<void>;
  isSubmitting?: boolean;
  serverError?: string | null;
}

export const ProfileSettingsForm: React.FC<ProfileSettingsFormProps> = ({
  email,
  initialValues,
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
  } = useForm<UpdateProfileInput>({
    resolver: zodResolver(updateProfileSchema),
    defaultValues: {
      firstName: initialValues.firstName,
      lastName: initialValues.lastName,
      nickname: initialValues.nickname ?? '',
      displayNameMode: initialValues.displayNameMode,
      bio: initialValues.bio ?? '',
      interests: initialValues.interests ?? [],
      age: initialValues.age ?? null,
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

        <TextInput
          label="Adres e-mail"
          value={email}
          disabled
          readOnly
          leftSection={<IconLock size={15} />}
          description="Adres e-mail jest przypisany na stałe i nie można go zmienić."
        />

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
              value={field.value}
              onChange={field.onChange}
              error={errors.displayNameMode?.message}
            />
          )}
        />

        <Textarea
          label="O mnie (opcjonalnie)"
          placeholder="Napisz kilka słów o sobie — co lubisz robić, na jakie spotkania masz ochotę..."
          minRows={2}
          autosize
          error={errors.bio?.message}
          {...register('bio')}
        />

        <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="sm">
          <Controller
            name="interests"
            control={control}
            render={({ field }) => (
              <TagsInput
                label="Zainteresowania (opcjonalnie)"
                placeholder="Wpisz i naciśnij Enter (np. spacery, kawa, bieganie)"
                maxTags={10}
                value={field.value ?? []}
                onChange={field.onChange}
                error={errors.interests?.message}
              />
            )}
          />

          <Controller
            name="age"
            control={control}
            render={({ field }) => (
              <NumberInput
                label="Wiek (opcjonalnie)"
                placeholder="np. 24"
                min={13}
                max={120}
                allowDecimal={false}
                value={field.value ?? ''}
                onChange={(val) => {
                  if (val === '' || val === null || val === undefined) {
                    field.onChange(null);
                    return;
                  }
                  const parsed = typeof val === 'number' ? val : Number(val);
                  field.onChange(Number.isNaN(parsed) ? null : parsed);
                }}
                error={errors.age?.message}
              />
            )}
          />
        </SimpleGrid>

        <Button
          type="submit"
          color="teal"
          size="md"
          loading={isSubmitting}
          leftSection={<IconDeviceFloppy size={18} />}
        >
          Zapisz dane użytkownika
        </Button>
      </Stack>
    </form>
  );
};
