import type { Meta, StoryObj } from '@storybook/react-vite';
import type { MeetingSummary } from '@together/shared';
import { MeetingCard } from './MeetingCard';

const baseMeeting: MeetingSummary = {
  id: 'm-1',
  creatorId: 'u-1',
  creatorName: 'Michał',
  creatorIsAdmin: false,
  title: 'Spontaniczny spacer po Parku Łazienkowskim',
  description: 'Jestem już przy wejściu od ul. Belwederskiej, chętnie przejdę się i pogadam przy kawie!',
  mode: 'NOW',
  category: 'WALK',
  startsAt: new Date().toISOString(),
  durationMinutes: 90,
  lat: 52.2151,
  lng: 21.0352,
  locationName: 'Park Łazienkowski, Warszawa',
  maxParticipants: 2,
  ageMin: 20,
  ageMax: 30,
  acceptedCount: 1,
  status: 'OPEN',
  isArchived: false,
  distanceKm: 1.4,
  myDecision: null,
  isCreator: false,
  createdAt: new Date().toISOString(),
};

const meta: Meta<typeof MeetingCard> = {
  title: 'Components/MeetingCard',
  component: MeetingCard,
  args: {
    meeting: baseMeeting,
    isAuthenticated: true,
  },
};

export default meta;
type Story = StoryObj<typeof MeetingCard>;

export const LiveNow: Story = {};

export const ScheduledUnlimited: Story = {
  args: {
    meeting: {
      ...baseMeeting,
      mode: 'SCHEDULED',
      title: 'Wieczorne planszówki nad Wisłą',
      startsAt: new Date(Date.now() + 86_400_000).toISOString(),
      maxParticipants: null,
      acceptedCount: 3,
      distanceKm: 0.35,
    },
  },
};

export const AcceptedByMe: Story = {
  args: {
    meeting: {
      ...baseMeeting,
      myDecision: 'ACCEPTED',
    },
    onLeave: () => {},
  },
};

export const FullCapacity: Story = {
  args: {
    meeting: {
      ...baseMeeting,
      maxParticipants: 1,
      acceptedCount: 1,
      status: 'FULL',
    },
  },
};

export const OwnMeeting: Story = {
  args: {
    meeting: {
      ...baseMeeting,
      isCreator: true,
    },
    onEdit: () => {},
  },
};

export const ArchivedMeeting: Story = {
  args: {
    meeting: {
      ...baseMeeting,
      mode: 'SCHEDULED',
      startsAt: new Date(Date.now() - 2 * 86_400_000).toISOString(),
      isArchived: true,
      myDecision: 'ACCEPTED',
    },
  },
};
