import type { Meta, StoryObj } from '@storybook/react-vite';
import { Paper, Text } from '@mantine/core';
import { CreateMeetingForm } from './CreateMeetingForm';

const meta: Meta<typeof CreateMeetingForm> = {
  title: 'Forms/CreateMeetingForm',
  component: CreateMeetingForm,
  args: {
    onSubmit: () => {},
    defaultLocation: {
      lat: 52.2151,
      lng: 21.0352,
      label: 'Park Łazienkowski, Warszawa',
    },
    renderMap: ({ value }) => (
      <Paper withBorder p="md" bg="gray.0">
        <Text size="sm" c="dimmed">
          Podgląd mapy w Storybooku — wybrany punkt:{' '}
          {value ? `${value.lat.toFixed(4)}, ${value.lng.toFixed(4)}` : 'brak'}
        </Text>
      </Paper>
    ),
  },
};

export default meta;
type Story = StoryObj<typeof CreateMeetingForm>;

export const Default: Story = {};

export const EditExistingMeeting: Story = {
  args: {
    isEditMode: true,
    minParticipantsLimit: 2,
    initialValues: {
      title: 'Spontaniczny spacer po Parku Łazienkowskim',
      description: 'Spotykamy się przy głównym wejściu od ul. Belwederskiej.',
      mode: 'NOW',
      durationMinutes: 90,
      lat: 52.2151,
      lng: 21.0352,
      locationName: 'Park Łazienkowski, Warszawa',
      maxParticipants: 4,
    },
  },
};
