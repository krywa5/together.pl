import { describe, it, expect, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { MeetingComment } from '@together/shared';
import { renderWithMantine } from '../../test/renderWithMantine';
import { MeetingCommentsSection } from './MeetingCommentsSection';

const sampleComments: MeetingComment[] = [
  {
    id: 'c-1',
    meetingId: 'm-1',
    authorId: 'u-1',
    authorName: 'Maja',
    authorIsAdmin: true,
    authorAvatarUrl: null,
    authorRole: 'CREATOR',
    content: 'Czekam przy fontannie!',
    createdAt: new Date().toISOString(),
  },
  {
    id: 'c-2',
    meetingId: 'm-1',
    authorId: 'u-2',
    authorName: 'Kamil',
    authorIsAdmin: false,
    authorAvatarUrl: null,
    authorRole: 'PARTICIPANT',
    content: 'Już idę!',
    createdAt: new Date().toISOString(),
  },
  {
    id: 'c-3',
    meetingId: 'm-1',
    authorId: 'u-3',
    authorName: 'Zosia',
    authorIsAdmin: false,
    authorAvatarUrl: null,
    authorRole: 'NONE',
    content: 'Ile osób jest już na miejscu?',
    createdAt: new Date().toISOString(),
  },
];

describe('MeetingCommentsSection', () => {
  it('renders creator, participant, and regular comments with proper tags', () => {
    renderWithMantine(
      <MeetingCommentsSection
        comments={sampleComments}
        isAuthenticated={true}
        onAddComment={vi.fn()}
      />,
    );

    expect(screen.getByText('Komentarze (3)')).toBeInTheDocument();
    expect(screen.getByText('założyciel')).toBeInTheDocument();
    expect(screen.getByText('bierze udział')).toBeInTheDocument();
    expect(screen.getByText('Czekam przy fontannie!')).toBeInTheDocument();
    expect(screen.getByText('Już idę!')).toBeInTheDocument();
    expect(screen.getByText('Ile osób jest już na miejscu?')).toBeInTheDocument();
  });

  it('validates empty comment and submits a new comment for logged-in user', async () => {
    const user = userEvent.setup();
    const onAddComment = vi.fn().mockResolvedValue(undefined);

    renderWithMantine(
      <MeetingCommentsSection
        comments={[]}
        isAuthenticated={true}
        onAddComment={onAddComment}
      />,
    );

    await user.click(screen.getByRole('button', { name: /dodaj komentarz/i }));
    expect(await screen.findByText(/komentarz nie może być pusty/i)).toBeInTheDocument();
    expect(onAddComment).not.toHaveBeenCalled();

    const textarea = screen.getByLabelText(/dodaj komentarz/i);
    await user.type(textarea, 'Będę za 5 minut!');
    await user.click(screen.getByRole('button', { name: /dodaj komentarz/i }));

    expect(onAddComment).toHaveBeenCalledWith({ content: 'Będę za 5 minut!' });
  });

  it('shows login prompt instead of form when user is not logged in', async () => {
    const user = userEvent.setup();
    const onLoginClick = vi.fn();

    renderWithMantine(
      <MeetingCommentsSection
        comments={sampleComments}
        isAuthenticated={false}
        onAddComment={vi.fn()}
        onLoginClick={onLoginClick}
      />,
    );

    expect(screen.queryByLabelText(/dodaj komentarz/i)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /zaloguj się/i }));
    expect(onLoginClick).toHaveBeenCalledTimes(1);
  });
});
