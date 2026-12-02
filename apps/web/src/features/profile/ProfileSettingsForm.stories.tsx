import type { Meta, StoryObj } from '@storybook/react-vite';
import { ProfileSettingsForm } from './ProfileSettingsForm';

const meta: Meta<typeof ProfileSettingsForm> = {
  title: 'Forms/ProfileSettingsForm',
  component: ProfileSettingsForm,
  args: {
    email: 'krystian@together.pl',
    initialValues: {
      firstName: 'Krystian',
      lastName: 'Kowalski',
      nickname: 'Krisu',
      displayNameMode: 'FIRST_NAME_AND_NICKNAME',
    },
    onSubmit: () => {},
  },
};

export default meta;
type Story = StoryObj<typeof ProfileSettingsForm>;

export const WithNicknameUnlocked: Story = {};

export const WithoutNicknameLocked: Story = {
  args: {
    initialValues: {
      firstName: 'Krystian',
      lastName: 'Kowalski',
      nickname: null,
      displayNameMode: 'FULL_NAME',
    },
  },
};
