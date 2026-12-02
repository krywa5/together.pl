import { describe, it, expect, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithMantine } from '../../test/renderWithMantine';
import { CreateMeetingForm } from './CreateMeetingForm';

describe('CreateMeetingForm', () => {
  it('validates required title and submits a valid NOW meeting', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();

    renderWithMantine(
      <CreateMeetingForm
        defaultLocation={{ lat: 52.2151, lng: 21.0352, label: 'Park Łazienkowski' }}
        onSubmit={onSubmit}
        renderMap={() => <div data-testid="mock-map" />}
      />,
    );

    await user.click(
      screen.getByRole('button', { name: /opublikuj spotkanie/i }),
    );
    expect(
      await screen.findByText(/tytuł musi mieć co najmniej 3 znaki/i),
    ).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText(/co planujesz/i), 'Spacer po parku');
    await user.click(
      screen.getByRole('button', { name: /opublikuj spotkanie/i }),
    );

    expect(onSubmit).toHaveBeenCalledTimes(1);
    const submitted = onSubmit.mock.calls[0]?.[0];
    expect(submitted).toMatchObject({
      title: 'Spacer po parku',
      mode: 'NOW',
      durationMinutes: null,
      lat: 52.2151,
      lng: 21.0352,
      locationName: 'Park Łazienkowski',
      maxParticipants: null,
    });
  });

  it('reveals DateTimePicker when switched to SCHEDULED mode', async () => {
    const user = userEvent.setup();

    renderWithMantine(
      <CreateMeetingForm
        onSubmit={vi.fn()}
        renderMap={() => <div data-testid="mock-map" />}
      />,
    );

    expect(screen.queryByText(/data i godzina spotkania/i)).not.toBeInTheDocument();
    await user.click(screen.getByText(/planowany termin/i));
    expect(screen.getByText(/data i godzina spotkania/i)).toBeInTheDocument();
  });

  it('pre-fills initialValues in edit mode and submits updated meeting data', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();

    renderWithMantine(
      <CreateMeetingForm
        isEditMode
        minParticipantsLimit={2}
        initialValues={{
          title: 'Stary tytuł spotkania',
          description: 'Pierwotny opis',
          mode: 'NOW',
          lat: 52.2297,
          lng: 21.0122,
          locationName: 'Park Saski',
          maxParticipants: 3,
        }}
        onSubmit={onSubmit}
        renderMap={() => <div data-testid="mock-map" />}
      />,
    );

    const titleInput = screen.getByLabelText(/co planujesz/i);
    expect(titleInput).toHaveValue('Stary tytuł spotkania');

    await user.clear(titleInput);
    await user.type(titleInput, 'Zaktualizowany spacer po parku');
    await user.click(screen.getByRole('button', { name: /zapisz zmiany w spotkaniu/i }));

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[0]?.[0]).toMatchObject({
      title: 'Zaktualizowany spacer po parku',
      description: 'Pierwotny opis',
      locationName: 'Park Saski',
      maxParticipants: 3,
    });
  });

  it('validates optional durationMinutes bounds (min 15 min, max 24h / 1440 min)', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();

    renderWithMantine(
      <CreateMeetingForm
        defaultLocation={{ lat: 52.2151, lng: 21.0352, label: 'Park Łazienkowski' }}
        onSubmit={onSubmit}
        renderMap={() => <div data-testid="mock-map" />}
      />,
    );

    await user.type(screen.getByLabelText(/co planujesz/i), 'Dłuższy spacer');
    const durationInput = screen.getByLabelText(/czas trwania w minutach/i);

    await user.type(durationInput, '10');
    await user.click(screen.getByRole('button', { name: /opublikuj spotkanie/i }));
    expect(await screen.findByText(/minimalny czas trwania to 15 minut/i)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();

    await user.clear(durationInput);
    await user.type(durationInput, '1500');
    await user.click(screen.getByRole('button', { name: /opublikuj spotkanie/i }));
    expect(await screen.findByText(/maksymalny czas trwania to 24 godziny/i)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: '1 godz.' }));
    await user.click(screen.getByRole('button', { name: /opublikuj spotkanie/i }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[0]?.[0]).toMatchObject({
      title: 'Dłuższy spacer',
      durationMinutes: 60,
    });
  });
});
