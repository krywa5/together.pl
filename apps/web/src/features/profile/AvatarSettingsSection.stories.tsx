import type { Meta, StoryObj } from '@storybook/react-vite';
import { AvatarSettingsSection } from './AvatarSettingsSection';

const meta: Meta<typeof AvatarSettingsSection> = {
  title: 'Profile/AvatarSettingsSection',
  component: AvatarSettingsSection,
  args: {
    displayName: 'Krystian (Krisu)',
    email: 'krystian@together.pl',
    avatarUrl: null,
    onUpload: () => {},
    onDelete: () => {},
  },
};

export default meta;
type Story = StoryObj<typeof AvatarSettingsSection>;

export const WithoutAvatar: Story = {};

export const WithAvatar: Story = {
  args: {
    avatarUrl:
      'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="%2312b886"/><text x="50%" y="56%" text-anchor="middle" fill="white" font-family="sans-serif" font-size="28" font-weight="700">KR</text></svg>',
  },
};
