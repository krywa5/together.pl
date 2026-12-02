import type { Meta, StoryObj } from '@storybook/react-vite';
import { LoginForm } from './LoginForm';

const meta: Meta<typeof LoginForm> = {
  title: 'Forms/LoginForm',
  component: LoginForm,
  args: {
    onSubmit: () => {},
    isSubmitting: false,
    serverError: null,
  },
};

export default meta;
type Story = StoryObj<typeof LoginForm>;

export const Default: Story = {};

export const WithServerError: Story = {
  args: {
    serverError: 'Nieprawidłowy adres e-mail lub hasło.',
  },
};
