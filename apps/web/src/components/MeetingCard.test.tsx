import { describe, it, expect, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { MeetingSummary } from '@together/shared';
import { renderWithMantine } from '../test/renderWithMantine';
import { MeetingCard } from './MeetingCard';

const sampleMeeting: MeetingSummary = {
  id: 'm-123',
  creatorId: 'u-1',
  creatorName: 'Adam',
  creatorIsAdmin: false,
  title: 'Spacer po parku',
  description: 'Szukam towarzystwa na kawę i spacer.',
  mode: 'NOW',
  category: 'WALK',
  startsAt: new Date().toISOString(),
  durationMinutes: 90,
  lat: 52.2151,
  lng: 21.0352,
  locationName: 'Park Łazienkowski',
  maxParticipants: 2,
  ageMin: null,
  ageMax: null,
  acceptedCount: 1,
  status: 'OPEN',
  isArchived: false,
  distanceKm: 1.2,
  myDecision: null,
  isCreator: false,
  createdAt: new Date().toISOString(),
};

describe('MeetingCard', () => {
  it('calls onAccept and onReject when buttons are clicked', async () => {
    const user = userEvent.setup();
    const onAccept = vi.fn();
    const onReject = vi.fn();

    renderWithMantine(
      <MeetingCard
        meeting={sampleMeeting}
        isAuthenticated={true}
        onAccept={onAccept}
        onReject={onReject}
      />,
    );

    expect(screen.getByText('Spacer po parku')).toBeInTheDocument();
    expect(screen.getByText('Już tu jestem')).toBeInTheDocument();
    expect(screen.getByText('1,2 km')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /akceptuj/i }));
    expect(onAccept).toHaveBeenCalledWith('m-123');

    await user.click(screen.getByRole('button', { name: /odrzuć/i }));
    expect(onReject).toHaveBeenCalledWith('m-123');
  });

  it('disables Accept button when meeting is full', () => {
    renderWithMantine(
      <MeetingCard
        meeting={{ ...sampleMeeting, status: 'FULL', acceptedCount: 2 }}
        isAuthenticated={true}
      />,
    );

    expect(screen.getByRole('button', { name: /akceptuj/i })).toBeDisabled();
    expect(screen.getByText('Komplet miejsc')).toBeInTheDocument();
  });

  it('shows accepted confirmation badge instead of buttons after accepting', () => {
    renderWithMantine(
      <MeetingCard
        meeting={{ ...sampleMeeting, myDecision: 'ACCEPTED' }}
        isAuthenticated={true}
      />,
    );

    expect(screen.getByText(/zaakceptowano — bierzesz udział/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /akceptuj/i })).not.toBeInTheDocument();
  });

  it('shows Edit button for the creator and invokes onEdit', async () => {
    const user = userEvent.setup();
    const onEdit = vi.fn();

    renderWithMantine(
      <MeetingCard
        meeting={{ ...sampleMeeting, isCreator: true }}
        isAuthenticated={true}
        onEdit={onEdit}
      />,
    );

    const editBtn = screen.getByRole('button', { name: /edytuj/i });
    await user.click(editBtn);
    expect(onEdit).toHaveBeenCalledWith('m-123');
    expect(screen.queryByRole('button', { name: /akceptuj/i })).not.toBeInTheDocument();
  });

  it('displays Archived badge and past participation status for archived meetings', () => {
    renderWithMantine(
      <MeetingCard
        meeting={{ ...sampleMeeting, isArchived: true, myDecision: 'ACCEPTED' }}
        isAuthenticated={true}
      />,
    );

    expect(screen.getByText(/archiwalne/i)).toBeInTheDocument();
    expect(screen.getByText(/brałeś\(aś\) udział/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /akceptuj/i })).not.toBeInTheDocument();
  });

  it('shows Leave button for accepted active meetings and calls onLeave', async () => {
    const user = userEvent.setup();
    const onLeave = vi.fn();

    renderWithMantine(
      <MeetingCard
        meeting={{ ...sampleMeeting, myDecision: 'ACCEPTED' }}
        isAuthenticated={true}
        onLeave={onLeave}
      />,
    );

    await user.click(screen.getByRole('button', { name: /wypisz się/i }));
    expect(onLeave).toHaveBeenCalledWith('m-123');
  });

  it('shows Rejected badge and allows changing mind to join', async () => {
    const user = userEvent.setup();
    const onAccept = vi.fn();

    renderWithMantine(
      <MeetingCard
        meeting={{ ...sampleMeeting, myDecision: 'REJECTED' }}
        isAuthenticated={true}
        onAccept={onAccept}
      />,
    );

    expect(screen.getByText('Odrzucone')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /odrzuć/i })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /zmień zdanie i dołącz/i }));
    expect(onAccept).toHaveBeenCalledWith('m-123');
  });

  it('renders Admin icon badge and Edit button for admin viewing someone else meeting', () => {
    renderWithMantine(
      <MeetingCard
        meeting={{ ...sampleMeeting, creatorIsAdmin: true }}
        isAuthenticated={true}
        isAdmin={true}
        onEdit={vi.fn()}
      />,
    );

    expect(screen.getByRole('img', { name: 'Admin' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /edytuj/i })).toBeInTheDocument();
  });
});
