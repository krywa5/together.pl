import type React from 'react';
import type { ReactNode } from 'react';
import { useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Group,
  NumberInput,
  SegmentedControl,
  Select,
  SimpleGrid,
  Stack,
  Switch,
  Text,
  Textarea,
  TextInput,
} from '@mantine/core';
import { DateTimePicker } from '@mantine/dates';
import {
  IconAlertCircle,
  IconCalendarEvent,
  IconClock,
  IconDeviceFloppy,
  IconFlame,
  IconSend,
} from '@tabler/icons-react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
import {
  createMeetingSchema,
  formatDurationMinutes,
  MAX_MEETING_DURATION_MINUTES,
  MEETING_CATEGORY_LIST,
  MIN_MEETING_DURATION_MINUTES,
  type CreateMeetingInput,
} from '@together/shared';
import { LocationPickerMap, type SelectedLocation } from '../../components/LocationPickerMap';

export interface CreateMeetingFormProps {
  defaultLocation?: SelectedLocation | null;
  initialValues?: Partial<CreateMeetingInput>;
  submitLabel?: string;
  isEditMode?: boolean;
  minParticipantsLimit?: number;
  onSubmit: (values: CreateMeetingInput) => void | Promise<void>;
  isSubmitting?: boolean;
  serverError?: string | null;
  renderMap?: (props: {
    value: SelectedLocation | null;
    onChange: (loc: SelectedLocation) => void;
    pinVariant: 'now' | 'scheduled';
  }) => ReactNode;
}

const toLocalDateTimeString = (iso: string | null | undefined): string | null => {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:00`;
};

const fromDateTimePickerValue = (value: string | null): string | null => {
  if (!value) return null;
  const normalized = value.includes('T') ? value : value.replace(' ', 'T');
  const parsed = new Date(normalized);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
};

const DURATION_PRESETS = [
  { minutes: 15, label: '15 min' },
  { minutes: 30, label: '30 min' },
  { minutes: 60, label: '1 godz.' },
  { minutes: 120, label: '2 godz.' },
  { minutes: 240, label: '4 godz.' },
];

const AGE_RANGE_PRESETS: Array<{ label: string; min: number | null; max: number | null }> = [
  { label: 'Dla każdego', min: null, max: null },
  { label: '18–25', min: 18, max: 25 },
  { label: '20–30', min: 20, max: 30 },
  { label: '25–35', min: 25, max: 35 },
  { label: '30+', min: 30, max: null },
];

export const CreateMeetingForm: React.FC<CreateMeetingFormProps> = ({
  defaultLocation = null,
  initialValues,
  submitLabel,
  isEditMode = false,
  minParticipantsLimit = 1,
  onSubmit,
  isSubmitting = false,
  serverError = null,
  renderMap,
}) => {
  const effectiveMinLimit = Math.max(1, minParticipantsLimit);
  const [hasLimit, setHasLimit] = useState(
    initialValues?.maxParticipants !== undefined && initialValues.maxParticipants !== null,
  );

  const {
    register,
    control,
    watch,
    setValue,
    handleSubmit,
    formState: { errors },
  } = useForm<CreateMeetingInput>({
    resolver: zodResolver(createMeetingSchema),
    defaultValues: {
      title: initialValues?.title ?? '',
      description: initialValues?.description ?? '',
      mode: initialValues?.mode ?? 'NOW',
      category: initialValues?.category ?? 'WALK',
      startsAt: initialValues?.startsAt ?? null,
      durationMinutes: initialValues?.durationMinutes ?? null,
      lat: initialValues?.lat ?? defaultLocation?.lat ?? 52.2297,
      lng: initialValues?.lng ?? defaultLocation?.lng ?? 21.0122,
      locationName: initialValues?.locationName ?? defaultLocation?.label ?? '',
      maxParticipants: initialValues?.maxParticipants ?? null,
      ageMin: initialValues?.ageMin ?? null,
      ageMax: initialValues?.ageMax ?? null,
    },
  });

  const mode = watch('mode');
  const lat = watch('lat');
  const lng = watch('lng');
  const locationName = watch('locationName');
  const ageMin = watch('ageMin');
  const ageMax = watch('ageMax');

  const selectedLocation: SelectedLocation = {
    lat,
    lng,
    label: locationName || undefined,
  };

  const handleLocationChange = (loc: SelectedLocation) => {
    setValue('lat', loc.lat, { shouldValidate: true });
    setValue('lng', loc.lng, { shouldValidate: true });
    if (loc.label && !locationName.trim()) {
      setValue('locationName', loc.label, { shouldValidate: true });
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <Stack gap="md">
        {serverError && (
          <Alert color="red" icon={<IconAlertCircle size={16} />} variant="light">
            {serverError}
          </Alert>
        )}

        <Box>
          <Text size="sm" fw={600} mb={6}>
            Kiedy spotkanie?
          </Text>
          <Controller
            name="mode"
            control={control}
            render={({ field }) => (
              <SegmentedControl
                fullWidth
                color={field.value === 'NOW' ? 'orange' : 'teal'}
                value={field.value}
                onChange={(val) => {
                  field.onChange(val);
                  if (val === 'NOW') {
                    setValue('startsAt', null);
                  }
                }}
                data={[
                  {
                    value: 'NOW',
                    label: (
                      <Group gap={6} justify="center">
                        <IconFlame size={16} />
                        <span>Już tu jestem!</span>
                      </Group>
                    ),
                  },
                  {
                    value: 'SCHEDULED',
                    label: (
                      <Group gap={6} justify="center">
                        <IconCalendarEvent size={16} />
                        <span>Planowany termin</span>
                      </Group>
                    ),
                  },
                ]}
              />
            )}
          />
        </Box>

        {mode === 'SCHEDULED' && (
          <Controller
            name="startsAt"
            control={control}
            render={({ field }) => (
              <DateTimePicker
                label="Data i godzina spotkania"
                placeholder="Wybierz datę i godzinę"
                required
                value={toLocalDateTimeString(field.value)}
                onChange={(val) => field.onChange(fromDateTimePickerValue(val))}
                error={errors.startsAt?.message}
                minDate={new Date()}
              />
            )}
          />
        )}

        <TextInput
          label="Co planujesz?"
          placeholder="np. Spacer po Parku Łazienkowskim i kawa na wynos"
          required
          error={errors.title?.message}
          {...register('title')}
        />

        <Controller
          name="category"
          control={control}
          render={({ field }) => (
            <Select
              label="Kategoria spotkania"
              data={MEETING_CATEGORY_LIST.map((c) => ({ value: c.value, label: c.label }))}
              value={field.value}
              onChange={(val) => field.onChange(val ?? 'OTHER')}
              allowDeselect={false}
              error={errors.category?.message}
            />
          )}
        />

        <Controller
          name="durationMinutes"
          control={control}
          render={({ field }) => {
            const currentVal = field.value ?? null;
            const isValidPreview =
              currentVal !== null &&
              currentVal >= MIN_MEETING_DURATION_MINUTES &&
              currentVal <= MAX_MEETING_DURATION_MINUTES;

            return (
              <Stack gap={6}>
                <NumberInput
                  label="Czas trwania w minutach (opcjonalnie)"
                  description={
                    isValidPreview
                      ? `Wybrany czas: ${formatDurationMinutes(currentVal)} (min. 15 min, maks. 24 godz.)`
                      : 'Pozostaw puste, jeśli nie chcesz określać czasu (min. 15 min, maks. 24 godz. = 1440 min).'
                  }
                  placeholder="np. 60"
                  leftSection={<IconClock size={16} />}
                  step={15}
                  allowDecimal={false}
                  clampBehavior="none"
                  value={currentVal ?? ''}
                  onChange={(val) => {
                    if (val === '' || val === null || val === undefined) {
                      field.onChange(null);
                      return;
                    }
                    const parsed = typeof val === 'number' ? val : Number(val);
                    field.onChange(Number.isNaN(parsed) ? null : parsed);
                  }}
                  error={errors.durationMinutes?.message}
                />
                <Group gap={6}>
                  {DURATION_PRESETS.map((preset) => (
                    <Button
                      key={preset.minutes}
                      type="button"
                      size="compact-xs"
                      variant={currentVal === preset.minutes ? 'filled' : 'light'}
                      color="teal"
                      onClick={() => field.onChange(preset.minutes)}
                    >
                      {preset.label}
                    </Button>
                  ))}
                  {currentVal !== null && (
                    <Button
                      type="button"
                      size="compact-xs"
                      variant="subtle"
                      color="gray"
                      onClick={() => field.onChange(null)}
                    >
                      Wyczyść
                    </Button>
                  )}
                </Group>
              </Stack>
            );
          }}
        />

        <Textarea
          label="Krótki opis (opcjonalnie)"
          placeholder="Napisz gdzie dokładnie stoisz, jak Cię poznać albo na co masz ochotę..."
          minRows={3}
          error={errors.description?.message}
          {...register('description')}
        />

        <TextInput
          label="Nazwa miejsca"
          placeholder="np. Park Łazienkowski — wejście od Belwederskiej"
          required
          error={errors.locationName?.message}
          {...register('locationName')}
        />

        <Box>
          <Text size="sm" fw={600} mb={6}>
            Wskaż miejsce spotkania na mapie
          </Text>
          {renderMap ? (
            renderMap({
              value: selectedLocation,
              onChange: handleLocationChange,
              pinVariant: mode === 'NOW' ? 'now' : 'scheduled',
            })
          ) : (
            <LocationPickerMap
              value={selectedLocation}
              onChange={handleLocationChange}
              pinVariant={mode === 'NOW' ? 'now' : 'scheduled'}
            />
          )}
        </Box>

        <Stack gap="xs">
          <Text size="sm" fw={600}>
            Sugerowany przedział wiekowy (opcjonalnie)
          </Text>
          <Group gap={6}>
            {AGE_RANGE_PRESETS.map((preset) => {
              const isSelected = (ageMin ?? null) === preset.min && (ageMax ?? null) === preset.max;
              return (
                <Button
                  key={preset.label}
                  type="button"
                  size="compact-xs"
                  variant={isSelected ? 'filled' : 'light'}
                  color="teal"
                  onClick={() => {
                    setValue('ageMin', preset.min, { shouldValidate: true });
                    setValue('ageMax', preset.max, { shouldValidate: true });
                  }}
                >
                  {preset.label}
                </Button>
              );
            })}
          </Group>
          <SimpleGrid cols={{ base: 1, xs: 2 }} spacing="sm">
            <Controller
              name="ageMin"
              control={control}
              render={({ field }) => (
                <NumberInput
                  label="Wiek od"
                  placeholder="np. 18"
                  min={13}
                  max={99}
                  allowDecimal={false}
                  clampBehavior="none"
                  value={field.value ?? ''}
                  onChange={(val) => {
                    if (val === '' || val === null || val === undefined) {
                      field.onChange(null);
                      return;
                    }
                    const parsed = typeof val === 'number' ? val : Number(val);
                    field.onChange(Number.isNaN(parsed) ? null : parsed);
                  }}
                  error={errors.ageMin?.message}
                />
              )}
            />
            <Controller
              name="ageMax"
              control={control}
              render={({ field }) => (
                <NumberInput
                  label="Wiek do"
                  placeholder="np. 30"
                  min={13}
                  max={99}
                  allowDecimal={false}
                  clampBehavior="none"
                  value={field.value ?? ''}
                  onChange={(val) => {
                    if (val === '' || val === null || val === undefined) {
                      field.onChange(null);
                      return;
                    }
                    const parsed = typeof val === 'number' ? val : Number(val);
                    field.onChange(Number.isNaN(parsed) ? null : parsed);
                  }}
                  error={errors.ageMax?.message}
                />
              )}
            />
          </SimpleGrid>
        </Stack>

        <Stack gap="xs">
          <Switch
            label="Ustaw limit uczestników (np. 1 osoba na spacer 1-na-1)"
            checked={hasLimit}
            color="teal"
            onChange={(e) => {
              const checked = e.currentTarget.checked;
              setHasLimit(checked);
              setValue('maxParticipants', checked ? effectiveMinLimit : null, {
                shouldValidate: true,
              });
            }}
          />

          {hasLimit && (
            <Controller
              name="maxParticipants"
              control={control}
              render={({ field }) => (
                <NumberInput
                  label="Maksymalna liczba osób, które mogą dołączyć"
                  description={
                    effectiveMinLimit > 1
                      ? `Do spotkania dołączyło już ${effectiveMinLimit} osób — limit nie może być niższy.`
                      : undefined
                  }
                  min={effectiveMinLimit}
                  max={50}
                  value={field.value ?? effectiveMinLimit}
                  onChange={(val) =>
                    field.onChange(
                      typeof val === 'number' ? val : Number(val) || effectiveMinLimit,
                    )
                  }
                  error={errors.maxParticipants?.message}
                />
              )}
            />
          )}
        </Stack>

        <Button
          type="submit"
          size="md"
          color={mode === 'NOW' ? 'orange' : 'teal'}
          loading={isSubmitting}
          leftSection={isEditMode ? <IconDeviceFloppy size={18} /> : <IconSend size={18} />}
        >
          {submitLabel ??
            (isEditMode
              ? 'Zapisz zmiany w spotkaniu'
              : 'Opublikuj spotkanie i powiadom osoby w okolicy')}
        </Button>
      </Stack>
    </form>
  );
};
