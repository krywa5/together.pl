import type { ReactElement } from 'react';
import { render, type RenderOptions } from '@testing-library/react';
import { MantineProvider } from '@mantine/core';
import { DatesProvider } from '@mantine/dates';
import { theme } from '../theme';

export const renderWithMantine = (
  ui: ReactElement,
  options?: Omit<RenderOptions, 'wrapper'>,
) => {
  return render(ui, {
    wrapper: ({ children }) => (
      <MantineProvider theme={theme}>
        <DatesProvider settings={{ locale: 'pl', firstDayOfWeek: 1 }}>
          {children}
        </DatesProvider>
      </MantineProvider>
    ),
    ...options,
  });
};

