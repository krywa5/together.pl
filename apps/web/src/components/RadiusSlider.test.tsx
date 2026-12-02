import { describe, it, expect, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { renderWithMantine } from '../test/renderWithMantine';
import { RadiusSlider } from './RadiusSlider';

describe('RadiusSlider', () => {
  it('displays 0–100 km bounds and explains immediate neighbors at 0 km', () => {
    renderWithMantine(<RadiusSlider value={0} onChange={vi.fn()} />);

    expect(screen.getByText('0 km (tuż obok, do 500 m)')).toBeInTheDocument();
    expect(screen.getByText(/od 1 metra do 500 metrów/i)).toBeInTheDocument();
    const slider = screen.getByRole('slider');
    expect(slider).toHaveAttribute('aria-valuemin', '0');
    expect(slider).toHaveAttribute('aria-valuemax', '100');
  });

  it('displays selected radius up to 100 km', () => {
    renderWithMantine(<RadiusSlider value={42} onChange={vi.fn()} />);

    expect(screen.getByText('do 42 km')).toBeInTheDocument();
    expect(screen.getByText(/od 0 km \(nawet 1 metr obok\) do 42 km/i)).toBeInTheDocument();
  });
});
