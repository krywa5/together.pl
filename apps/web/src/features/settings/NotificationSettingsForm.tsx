import type React from 'react';
import type { ReactNode } from 'react';
import { Alert, Box, Button, MultiSelect, Stack, Switch, Text, TextInput } from '@mantine/core';
import { IconAlertCircle, IconDeviceFloppy } from '@tabler/icons-react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
import {
  MEETING_CATEGORY_LIST,
  updateSettingsSchema,
  type MeetingCategory,
  type UpdateSettingsInput,
} from '@together/shared';
import { LocationPickerMap, type SelectedLocation } from '../../components/LocationPickerMap';
import { RadiusSlider } from '../../components/RadiusSlider';

export interface NotificationSettingsFormProps {
  initialValues: UpdateSettingsInput;
  onSubmit: (values: UpdateSettingsInput) => void | Promise<void>;
  isSubmitting?: boolean;
  serverError?: string | null;
  renderMap?: (props: {
    value: SelectedLocation | null;
    onChange: (loc: SelectedLocation) => void;
    radiusKm: number;
  }) => ReactNode;
}

export const NotificationSettingsForm: React.FC<NotificationSettingsFormProps> = ({
  initialValues,
  onSubmit,
  isSubmitting = false,
  serverError = null,
  renderMap,
}) => {
  const {
    control,
    watch,
    setValue,
    handleSubmit,
    formState: { errors },
  } = useForm<UpdateSettingsInput>({
    resolver: zodResolver(updateSettingsSchema),
    defaultValues: initialValues,
  });

  const notificationsEnabled = watch('notificationsEnabled');
  const radiusKm = watch('notificationRadiusKm');
  const homeLat = watch('homeLat');
  const homeLng = watch('homeLng');
  const homeLocationLabel = watch('homeLocationLabel');

  const selectedLocation: SelectedLocation | null =
    homeLat !== null && homeLng !== null
      ? { lat: homeLat, lng: homeLng, label: homeLocationLabel ?? undefined }
      : null;

  const handleLocationChange = (loc: SelectedLocation) => {
    setValue('homeLat', loc.lat, { shouldValidate: true });
    setValue('homeLng', loc.lng, { shouldValidate: true });
    if (loc.label) {
      setValue('homeLocationLabel', loc.label, { shouldValidate: true });
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <Stack gap="lg">
        {serverError && (
          <Alert color="red" icon={<IconAlertCircle size={16} />} variant="light">
            {serverError}
          </Alert>
        )}

        <Controller
          name="notificationsEnabled"
          control={control}
          render={({ field }) => (
            <Switch
              size="md"
              color="teal"
              checked={field.value}
              onChange={(e) => field.onChange(e.currentTarget.checked)}
              label="Chcę otrzymywać powiadomienia e-mail o nowych spotkaniach w okolicy"
              description="Wyślemy wiadomość, gdy ktoś utworzy spotkanie w wybranym przez Ciebie promieniu."
            />
          )}
        />

        <Controller
          name="commentNotificationsEnabled"
          control={control}
          render={({ field }) => (
            <Switch
              size="md"
              color="teal"
              checked={field.value}
              onChange={(e) => field.onChange(e.currentTarget.checked)}
              label="Powiadomienia e-mail o nowych komentarzach pod moimi spotkaniami"
              description="Wyślemy wiadomość, gdy ktoś skomentuje spotkanie, które organizujesz lub w którym bierzesz udział."
            />
          )}
        />

        <Controller
          name="notificationRadiusKm"
          control={control}
          render={({ field }) => (
            <RadiusSlider
              value={field.value}
              onChange={field.onChange}
              disabled={!notificationsEnabled}
            />
          )}
        />

        <Controller
          name="notificationCategories"
          control={control}
          render={({ field }) => (
            <MultiSelect
              label="Interesujące kategorie spotkań (opcjonalnie)"
              description="Pozostaw puste, aby otrzymywać powiadomienia ze wszystkich kategorii."
              placeholder="Wszystkie kategorie"
              disabled={!notificationsEnabled}
              clearable
              data={MEETING_CATEGORY_LIST.map((c) => ({ value: c.value, label: c.label }))}
              value={field.value ?? []}
              onChange={(vals) => field.onChange(vals as MeetingCategory[])}
            />
          )}
        />

        <Box>
          <Text size="sm" fw={600} mb={6}>
            Twoja bazowa lokalizacja (do wyliczania odległości i powiadomień)
          </Text>

          <Controller
            name="homeLocationLabel"
            control={control}
            render={({ field }) => (
              <TextInput
                mb="sm"
                label="Nazwa okolicy (opcjonalnie)"
                placeholder="np. Warszawa, Mokotów"
                value={field.value ?? ''}
                onChange={(e) => field.onChange(e.currentTarget.value || null)}
                error={errors.homeLocationLabel?.message}
              />
            )}
          />

          {renderMap ? (
            renderMap({
              value: selectedLocation,
              onChange: handleLocationChange,
              radiusKm,
            })
          ) : (
            <LocationPickerMap
              value={selectedLocation}
              onChange={handleLocationChange}
              radiusKm={radiusKm}
              pinVariant="home"
            />
          )}
        </Box>

        {notificationsEnabled && !selectedLocation && (
          <Alert color="yellow" variant="light">
            Wskaż swoją bazową lokalizację na mapie, abyśmy wiedzieli, które spotkania są w Twojej
            okolicy.
          </Alert>
        )}

        <Button
          type="submit"
          color="teal"
          size="md"
          loading={isSubmitting}
          leftSection={<IconDeviceFloppy size={18} />}
        >
          Zapisz ustawienia
        </Button>
      </Stack>
    </form>
  );
};
