import type { Meta, StoryObj } from '@storybook/react-vite';
import type { MeetingComment } from '@together/shared';
import { MeetingCommentsSection } from './MeetingCommentsSection';

const sampleComments: MeetingComment[] = [
  {
    id: 'c-1',
    meetingId: 'm-1',
    authorId: 'u-1',
    authorName: 'Michał',
    authorIsAdmin: true,
    authorAvatarUrl: null,
    authorRole: 'CREATOR',
    content: 'Jestem już przy wejściu od ul. Belwederskiej, mam zieloną kurtkę!',
    createdAt: new Date(Date.now() - 25 * 60_000).toISOString(),
  },
  {
    id: 'c-2',
    meetingId: 'm-1',
    authorId: 'u-2',
    authorName: 'Kasia',
    authorIsAdmin: false,
    authorAvatarUrl: null,
    authorRole: 'PARTICIPANT',
    content: 'Super, będę za 10 minut!',
    createdAt: new Date(Date.now() - 15 * 60_000).toISOString(),
  },
  {
    id: 'c-3',
    meetingId: 'm-1',
    authorId: 'u-3',
    authorName: 'Tomek',
    authorIsAdmin: false,
    authorAvatarUrl: null,
    authorRole: 'NONE',
    content: 'Czy planujecie też iść potem na kawę? Może jeszcze dołączę.',
    createdAt: new Date(Date.now() - 5 * 60_000).toISOString(),
  },
];

const meta: Meta<typeof MeetingCommentsSection> = {
  title: 'Meetings/MeetingCommentsSection',
  component: MeetingCommentsSection,
  args: {
    comments: sampleComments,
    isAuthenticated: true,
    onAddComment: () => {},
    onLoginClick: () => {},
  },
};

export default meta;
type Story = StoryObj<typeof MeetingCommentsSection>;

export const WithRoles: Story = {};

export const Empty: Story = {
  args: {
    comments: [],
  },
};

export const UnauthenticatedVisitor: Story = {
  args: {
    isAuthenticated: false,
  },
};
