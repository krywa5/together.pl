import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { RadiusSlider } from './RadiusSlider';

const meta: Meta<typeof RadiusSlider> = {
  title: 'Components/RadiusSlider',
  component: RadiusSlider,
  args: {
    value: 15,
    disabled: false,
  },
};

export default meta;
type Story = StoryObj<typeof RadiusSlider>;

export const Interactive: Story = {
  render: (args) => {
    const [value, setValue] = useState(args.value);
    return <RadiusSlider {...args} value={value} onChange={setValue} />;
  },
};

export const ZeroKmImmediateNeighbors: Story = {
  args: {
    value: 0,
    disabled: false,
  },
};

export const Max100Km: Story = {
  args: {
    value: 100,
    disabled: false,
  },
};

export const DisabledNotifications: Story = {
  args: {
    value: 25,
    disabled: true,
  },
};
