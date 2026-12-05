import { describe, it, expect } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithMantine } from '../test/renderWithMantine';
import { ColorSchemeToggle } from './ColorSchemeToggle';

describe('ColorSchemeToggle', () => {
  it('toggles between light and dark color schemes', async () => {
    const user = userEvent.setup();
    renderWithMantine(<ColorSchemeToggle />);

    const toDarkBtn = screen.getByRole('button', { name: /przełącz na tryb ciemny/i });
    await user.click(toDarkBtn);

    expect(
      await screen.findByRole('button', { name: /przełącz na tryb jasny/i }),
    ).toBeInTheDocument();
  });
});
