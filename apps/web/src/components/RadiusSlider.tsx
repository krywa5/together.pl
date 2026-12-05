import type React from 'react';
import { Badge, Box, Group, Slider, Text } from '@mantine/core';
import { MAX_NOTIFICATION_RADIUS_KM, MIN_NOTIFICATION_RADIUS_KM } from '@together/shared';

export interface RadiusSliderProps {
  value: number;
  onChange: (value: number) => void;
  disabled?: boolean;
  label?: string;
}

const MARKS = [
  { value: 0, label: '0 km' },
  { value: 25, label: '25 km' },
  { value: 50, label: '50 km' },
  { value: 75, label: '75 km' },
  { value: 100, label: '100 km' },
];

export const RadiusSlider: React.FC<RadiusSliderProps> = ({
  value,
  onChange,
  disabled = false,
  label = 'Promień okolicy dla powiadomień',
}) => {
  const badgeLabel = value === 0 ? '0 km (tuż obok, do 500 m)' : `do ${value} km`;

  return (
    <Box>
      <Group justify="space-between" mb={6}>
        <Text size="sm" fw={600}>
          {label}
        </Text>
        <Badge color={disabled ? 'gray' : 'teal'} variant="light" size="md">
          {badgeLabel}
        </Badge>
      </Group>

      <Slider
        aria-label={label}
        min={MIN_NOTIFICATION_RADIUS_KM}
        max={MAX_NOTIFICATION_RADIUS_KM}
        step={1}
        value={value}
        onChange={onChange}
        disabled={disabled}
        marks={MARKS}
        label={(val) => `${val} km`}
        color="teal"
        mb="lg"
      />

      <Text size="xs" c="dimmed" mt="xs">
        {value === 0
          ? 'Otrzymasz powiadomienie o spotkaniach tuż obok Ciebie (od 1 metra do 500 metrów).'
          : `Otrzymasz powiadomienie o każdym nowym spotkaniu w odległości od 0 km (nawet 1 metr obok) do ${value} km.`}
      </Text>
    </Box>
  );
};
