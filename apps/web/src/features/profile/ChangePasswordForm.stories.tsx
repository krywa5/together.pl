import type { Meta, StoryObj } from '@storybook/react-vite';
import { ChangePasswordForm } from './ChangePasswordForm';

const meta: Meta<typeof ChangePasswordForm> = {
  title: 'Forms/ChangePasswordForm',
  component: ChangePasswordForm,
  args: {
    onSubmit: () => {},
  },
};

export default meta;
type Story = StoryObj<typeof ChangePasswordForm>;

export const Default: Story = {};

export const WithError: Story = {
  args: {
    serverError: 'Obecne hasło jest nieprawidłowe.',
  },
};
