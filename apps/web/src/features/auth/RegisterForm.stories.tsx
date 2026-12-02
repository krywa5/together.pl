import type { Meta, StoryObj } from '@storybook/react-vite';
import { RegisterForm } from './RegisterForm';

const meta: Meta<typeof RegisterForm> = {
  title: 'Forms/RegisterForm',
  component: RegisterForm,
  args: {
    onSubmit: () => {},
    isSubmitting: false,
    serverError: null,
  },
};

export default meta;
type Story = StoryObj<typeof RegisterForm>;

export const Default: Story = {};
