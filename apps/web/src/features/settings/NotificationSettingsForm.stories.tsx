import type { Meta, StoryObj } from '@storybook/react-vite';
import { Paper, Text } from '@mantine/core';
import { NotificationSettingsForm } from './NotificationSettingsForm';

const meta: Meta<typeof NotificationSettingsForm> = {
  title: 'Forms/NotificationSettingsForm',
  component: NotificationSettingsForm,
  args: {
    initialValues: {
      notificationsEnabled: true,
      commentNotificationsEnabled: true,
      notificationRadiusKm: 12,
      notificationCategories: ['WALK', 'COFFEE'],
      homeLat: 52.2297,
      homeLng: 21.0122,
      homeLocationLabel: 'Warszawa, Śródmieście',
    },
    onSubmit: () => {},
    renderMap: ({ value, radiusKm }) => (
      <Paper withBorder p="md" bg="gray.0">
        <Text size="sm" c="dimmed">
          Podgląd mapy w Storybooku — punkt:{' '}
          {value ? `${value.lat.toFixed(4)}, ${value.lng.toFixed(4)}` : 'brak'} · promień:{' '}
          {radiusKm} km
        </Text>
      </Paper>
    ),
  },
};

export default meta;
type Story = StoryObj<typeof NotificationSettingsForm>;

export const Default: Story = {};
