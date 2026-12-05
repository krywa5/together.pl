import { describe, it, expect, beforeEach } from 'vitest';
import { createApp } from './app.js';
import { createDb } from './db/index.js';
import {
  createEmailService,
  DevEmailService,
  GmailSmtpEmailService,
  type EmailMessage,
  type EmailService,
} from './services/email.js';
import { sendUpcomingMeetingReminders } from './services/meetingNotifications.js';
import { createInMemoryD1 } from './test/inMemoryD1.js';
import type { Env } from './types.js';

class MockEmailService implements EmailService {
  public readonly sent: EmailMessage[] = [];

  async send(message: EmailMessage): Promise<void> {
    this.sent.push(message);
  }
}

describe('together.pl API integration tests', () => {
  let db: D1Database;
  let emailService: MockEmailService;
  let env: Env;
  let app: ReturnType<typeof createApp>;

  beforeEach(() => {
    db = createInMemoryD1();
    emailService = new MockEmailService();
    env = {
      DB: db,
      JWT_SECRET: 'test-jwt-secret-key-for-vitest-123456',
      APP_URL: 'http://localhost:5173',
      EMAIL_PROVIDER: 'dev',
    };
    app = createApp({ emailService, awaitNotifications: true });
  });

  async function apiRequest(
    path: string,
    init: RequestInit & { token?: string } = {},
  ) {
    const headers = new Headers(init.headers);
    if (init.body && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    if (init.token) {
      headers.set('Authorization', `Bearer ${init.token}`);
    }
    return app.request(path, { ...init, headers }, env);
  }

  async function registerUser(
    email: string,
    firstName: string,
    password = 'Password123!',
    extra: {
      lastName?: string;
      nickname?: string | null;
      displayNameMode?:
        | 'FIRST_NAME'
        | 'FULL_NAME'
        | 'NICKNAME'
        | 'FIRST_NAME_AND_NICKNAME';
    } = {},
  ) {
    const res = await apiRequest('/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        email,
        password,
        firstName,
        lastName: extra.lastName ?? 'Testowy',
        nickname: extra.nickname ?? null,
        displayNameMode: extra.displayNameMode ?? 'FIRST_NAME',
      }),
    });
    expect(res.status).toBe(201);
    return (await res.json()) as {
      token: string;
      user: {
        id: string;
        email: string;
        firstName: string;
        lastName: string;
        nickname: string | null;
        displayNameMode: string;
        displayName: string;
        avatarUrl: string | null;
      };
    };
  }

  async function verifyUserEmail(email: string) {
    const verifyEmail = [...emailService.sent]
      .reverse()
      .find((e) => e.kind === 'EMAIL_VERIFICATION' && e.to === email);
    const token = verifyEmail?.text.match(/verify-email\?token=([a-f0-9]+)/)?.[1];
    expect(token).toBeTruthy();
    const res = await apiRequest('/api/v1/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ token }),
    });
    expect(res.status).toBe(200);
  }

  it('serves health check and OpenAPI 3.1 spec for future mobile clients', async () => {
    const health = await apiRequest('/api/v1/health');
    expect(health.status).toBe(200);

    const doc = await apiRequest('/api/v1/doc');
    expect(doc.status).toBe(200);
    const spec = (await doc.json()) as { openapi: string; paths: Record<string, unknown> };
    expect(spec.openapi).toBe('3.1.0');
    expect(spec.paths['/api/v1/meetings']).toBeDefined();
    expect(spec.paths['/api/v1/users/me/settings']).toBeDefined();
  });

  it('requires authentication to create or respond to meetings', async () => {
    const createRes = await apiRequest('/api/v1/meetings', {
      method: 'POST',
      body: JSON.stringify({
        title: 'Spacer w parku',
        mode: 'NOW',
        lat: 52.2297,
        lng: 21.0122,
        locationName: 'Park Saski',
      }),
    });
    expect(createRes.status).toBe(401);

    const respondRes = await apiRequest('/api/v1/meetings/some-id/respond', {
      method: 'POST',
      body: JSON.stringify({ decision: 'ACCEPTED' }),
    });
    expect(respondRes.status).toBe(401);
  });

  it('registers, logs in, and updates notification radius settings (0-100 km)', async () => {
    const { token } = await registerUser('anna@together.pl', 'Anna');

    const dup = await apiRequest('/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        email: 'anna@together.pl',
        password: 'Password123!',
        firstName: 'Anna',
        lastName: 'Nowak',
      }),
    });
    expect(dup.status).toBe(409);

    const invalidRadius = await apiRequest('/api/v1/users/me/settings', {
      method: 'PATCH',
      token,
      body: JSON.stringify({
        notificationsEnabled: true,
        notificationRadiusKm: 150,
        homeLat: 52.2297,
        homeLng: 21.0122,
        homeLocationLabel: 'Warszawa',
      }),
    });
    expect(invalidRadius.status).toBe(400);

    const updatedRes = await apiRequest('/api/v1/users/me/settings', {
      method: 'PATCH',
      token,
      body: JSON.stringify({
        notificationsEnabled: true,
        notificationRadiusKm: 0,
        homeLat: 52.2297,
        homeLng: 21.0122,
        homeLocationLabel: 'Warszawa Centrum',
      }),
    });
    expect(updatedRes.status).toBe(200);
    const updated = (await updatedRes.json()) as {
      notificationRadiusKm: number;
      homeLocationLabel: string;
    };
    expect(updated.notificationRadiusKm).toBe(0);
    expect(updated.homeLocationLabel).toBe('Warszawa Centrum');
  });

  it('notifies nearby users (including 1m neighbor at 0km) and notifies creator on accept', async () => {
    const creator = await registerUser('adam@together.pl', 'Adam');
    await verifyUserEmail('adam@together.pl');
    const neighbor1m = await registerUser('kasia@together.pl', 'Kasia');
    const nearbyUser = await registerUser('marek@together.pl', 'Marek');
    const farUser = await registerUser('ola@together.pl', 'Ola');
    const mutedUser = await registerUser('piotr@together.pl', 'Piotr');

    // Kasia is 1 meter away with radius 0 km -> MUST be notified!
    await apiRequest('/api/v1/users/me/settings', {
      method: 'PATCH',
      token: neighbor1m.token,
      body: JSON.stringify({
        notificationsEnabled: true,
        notificationRadiusKm: 0,
        homeLat: 52.215109,
        homeLng: 21.0352,
        homeLocationLabel: 'Łazienki',
      }),
    });

    // Marek is ~2.3 km away with radius 5 km -> MUST be notified!
    await apiRequest('/api/v1/users/me/settings', {
      method: 'PATCH',
      token: nearbyUser.token,
      body: JSON.stringify({
        notificationsEnabled: true,
        notificationRadiusKm: 5,
        homeLat: 52.2297,
        homeLng: 21.0122,
        homeLocationLabel: 'Śródmieście',
      }),
    });

    // Ola is ~2.3 km away but has radius 1 km -> should NOT be notified
    await apiRequest('/api/v1/users/me/settings', {
      method: 'PATCH',
      token: farUser.token,
      body: JSON.stringify({
        notificationsEnabled: true,
        notificationRadiusKm: 1,
        homeLat: 52.2297,
        homeLng: 21.0122,
        homeLocationLabel: 'Śródmieście',
      }),
    });

    // Piotr is right next door but disabled notifications -> should NOT be notified
    await apiRequest('/api/v1/users/me/settings', {
      method: 'PATCH',
      token: mutedUser.token,
      body: JSON.stringify({
        notificationsEnabled: false,
        notificationRadiusKm: 100,
        homeLat: 52.2151,
        homeLng: 21.0352,
        homeLocationLabel: 'Łazienki',
      }),
    });

    // Adam creates a meeting at Łazienki Park with maxParticipants = 1
    const createRes = await apiRequest('/api/v1/meetings', {
      method: 'POST',
      token: creator.token,
      body: JSON.stringify({
        title: 'Szybki spacer po Łazienkach',
        description: 'Jestem przy wejściu od Belwederskiej, chętnie pogadam!',
        mode: 'NOW',
        lat: 52.2151,
        lng: 21.0352,
        locationName: 'Park Łazienkowski, Warszawa',
        maxParticipants: 1,
      }),
    });
    expect(createRes.status).toBe(201);
    const meeting = (await createRes.json()) as { id: string; status: string };
    expect(meeting.status).toBe('OPEN');

    // Verify nearby emails: Kasia (1m, 0km) & Marek (2.3km, 5km) only
    const nearbyEmails = emailService.sent.filter((e) => e.kind === 'NEARBY_MEETING');
    expect(nearbyEmails.map((e) => e.to).sort()).toEqual([
      'kasia@together.pl',
      'marek@together.pl',
    ]);

    // Marek rejects -> hidden from his list, no email to creator
    const rejectRes = await apiRequest(`/api/v1/meetings/${meeting.id}/respond`, {
      method: 'POST',
      token: nearbyUser.token,
      body: JSON.stringify({ decision: 'REJECTED' }),
    });
    expect(rejectRes.status).toBe(200);
    expect(
      emailService.sent.filter((e) => e.kind === 'PARTICIPANT_JOINED'),
    ).toHaveLength(0);

    const listForMarek = await apiRequest('/api/v1/meetings', {
      token: nearbyUser.token,
    });
    const listData = (await listForMarek.json()) as { meetings: Array<{ id: string }> };
    expect(listData.meetings.find((m) => m.id === meeting.id)).toBeUndefined();

    // Kasia accepts -> joins immediately, meeting becomes FULL, Adam receives email
    const acceptRes = await apiRequest(`/api/v1/meetings/${meeting.id}/respond`, {
      method: 'POST',
      token: neighbor1m.token,
      body: JSON.stringify({ decision: 'ACCEPTED' }),
    });
    expect(acceptRes.status).toBe(200);
    const afterAccept = (await acceptRes.json()) as {
      status: string;
      acceptedCount: number;
      myDecision: string;
    };
    expect(afterAccept.status).toBe('FULL');
    expect(afterAccept.acceptedCount).toBe(1);
    expect(afterAccept.myDecision).toBe('ACCEPTED');

    const joinEmails = emailService.sent.filter((e) => e.kind === 'PARTICIPANT_JOINED');
    expect(joinEmails).toHaveLength(1);
    expect(joinEmails[0]?.to).toBe('adam@together.pl');
    expect(joinEmails[0]?.subject).toContain('Kasia');

    // Ola tries to accept a full meeting -> 409 Conflict
    const fullRes = await apiRequest(`/api/v1/meetings/${meeting.id}/respond`, {
      method: 'POST',
      token: farUser.token,
      body: JSON.stringify({ decision: 'ACCEPTED' }),
    });
    expect(fullRes.status).toBe(409);
  });

  it('allows only creator to edit a meeting, validates capacity, reopens FULL meetings, and emails participants', async () => {
    const creator = await registerUser('creator@together.pl', 'Tomek');
    const participant = await registerUser('guest@together.pl', 'Ania');
    const secondGuest = await registerUser('guest2@together.pl', 'Bartek');

    const createRes = await apiRequest('/api/v1/meetings', {
      method: 'POST',
      token: creator.token,
      body: JSON.stringify({
        title: 'Kawa na mieście',
        description: 'Spotkajmy się na kawę.',
        mode: 'NOW',
        lat: 52.2297,
        lng: 21.0122,
        locationName: 'Kawiarnia Centrum',
        maxParticipants: 1,
      }),
    });
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as { id: string };

    // Ania joins -> meeting becomes FULL (1/1)
    const joinRes = await apiRequest(`/api/v1/meetings/${created.id}/respond`, {
      method: 'POST',
      token: participant.token,
      body: JSON.stringify({ decision: 'ACCEPTED' }),
    });
    expect(joinRes.status).toBe(200);

    // Non-creator tries to edit -> 403 Forbidden
    const forbiddenRes = await apiRequest(`/api/v1/meetings/${created.id}`, {
      method: 'PATCH',
      token: participant.token,
      body: JSON.stringify({
        title: 'Próba przejęcia',
        description: '',
        mode: 'NOW',
        lat: 52.2297,
        lng: 21.0122,
        locationName: 'Inne miejsce',
        maxParticipants: 2,
      }),
    });
    expect(forbiddenRes.status).toBe(403);

    // Creator edits details and raises maxParticipants from 1 to 2 -> status reopens to OPEN
    const scheduledIso = new Date(Date.now() + 3_600_000).toISOString();
    const editRes = await apiRequest(`/api/v1/meetings/${created.id}`, {
      method: 'PATCH',
      token: creator.token,
      body: JSON.stringify({
        title: 'Kawa i spacer nad Wisłą',
        description: 'Przenosimy się nad bulwary!',
        mode: 'SCHEDULED',
        startsAt: scheduledIso,
        lat: 52.24,
        lng: 21.03,
        locationName: 'Bulwary Wiślane',
        maxParticipants: 2,
      }),
    });
    expect(editRes.status).toBe(200);
    const edited = (await editRes.json()) as {
      title: string;
      locationName: string;
      mode: string;
      status: string;
      maxParticipants: number;
    };
    expect(edited.title).toBe('Kawa i spacer nad Wisłą');
    expect(edited.locationName).toBe('Bulwary Wiślane');
    expect(edited.mode).toBe('SCHEDULED');
    expect(edited.status).toBe('OPEN');
    expect(edited.maxParticipants).toBe(2);

    // Already accepted participant receives MEETING_UPDATED email
    const updateEmails = emailService.sent.filter((e) => e.kind === 'MEETING_UPDATED');
    expect(updateEmails).toHaveLength(1);
    expect(updateEmails[0]?.to).toBe('guest@together.pl');
    expect(updateEmails[0]?.subject).toContain('Kawa i spacer nad Wisłą');

    // Second guest can now join the reopened meeting (2/2)
    const join2Res = await apiRequest(`/api/v1/meetings/${created.id}/respond`, {
      method: 'POST',
      token: secondGuest.token,
      body: JSON.stringify({ decision: 'ACCEPTED' }),
    });
    expect(join2Res.status).toBe(200);

    // Creator cannot lower maxParticipants below current acceptedCount (2) -> 400
    const lowerLimitRes = await apiRequest(`/api/v1/meetings/${created.id}`, {
      method: 'PATCH',
      token: creator.token,
      body: JSON.stringify({
        title: 'Kawa i spacer nad Wisłą',
        description: 'Przenosimy się nad bulwary!',
        mode: 'SCHEDULED',
        startsAt: scheduledIso,
        lat: 52.24,
        lng: 21.03,
        locationName: 'Bulwary Wiślane',
        maxParticipants: 1,
      }),
    });
    expect(lowerLimitRes.status).toBe(400);
  });

  it('validates optional durationMinutes (15 min to 24h) on create and edit', async () => {
    const creator = await registerUser('time@together.pl', 'Kuba');

    // Too short (< 15 min) -> 400
    const tooShort = await apiRequest('/api/v1/meetings', {
      method: 'POST',
      token: creator.token,
      body: JSON.stringify({
        title: 'Krótka kawa',
        mode: 'NOW',
        durationMinutes: 10,
        lat: 52.2297,
        lng: 21.0122,
        locationName: 'Centrum',
      }),
    });
    expect(tooShort.status).toBe(400);

    // Too long (> 1440 min / 24h) -> 400
    const tooLong = await apiRequest('/api/v1/meetings', {
      method: 'POST',
      token: creator.token,
      body: JSON.stringify({
        title: 'Maraton weekendowy',
        mode: 'NOW',
        durationMinutes: 1441,
        lat: 52.2297,
        lng: 21.0122,
        locationName: 'Centrum',
      }),
    });
    expect(tooLong.status).toBe(400);

    // Valid durationMinutes = 90 -> 201
    const createdRes = await apiRequest('/api/v1/meetings', {
      method: 'POST',
      token: creator.token,
      body: JSON.stringify({
        title: 'Spacer z psem',
        mode: 'NOW',
        durationMinutes: 90,
        lat: 52.2297,
        lng: 21.0122,
        locationName: 'Park Skaryszewski',
      }),
    });
    expect(createdRes.status).toBe(201);
    const created = (await createdRes.json()) as { id: string; durationMinutes: number | null };
    expect(created.durationMinutes).toBe(90);

    // Update durationMinutes to 1440 (24h max) and then clear to null
    const update24h = await apiRequest(`/api/v1/meetings/${created.id}`, {
      method: 'PATCH',
      token: creator.token,
      body: JSON.stringify({
        title: 'Spacer z psem',
        description: '',
        mode: 'NOW',
        durationMinutes: 1440,
        lat: 52.2297,
        lng: 21.0122,
        locationName: 'Park Skaryszewski',
        maxParticipants: null,
      }),
    });
    expect(update24h.status).toBe(200);
    expect(((await update24h.json()) as { durationMinutes: number }).durationMinutes).toBe(1440);

    const clearDuration = await apiRequest(`/api/v1/meetings/${created.id}`, {
      method: 'PATCH',
      token: creator.token,
      body: JSON.stringify({
        title: 'Spacer z psem',
        description: '',
        mode: 'NOW',
        durationMinutes: null,
        lat: 52.2297,
        lng: 21.0122,
        locationName: 'Park Skaryszewski',
        maxParticipants: null,
      }),
    });
    expect(clearDuration.status).toBe(200);
    expect(((await clearDuration.json()) as { durationMinutes: number | null }).durationMinutes).toBeNull();
  });

  it('hides archived meetings by default, shows them with includeArchived=true, and returns all user participations', async () => {
    const alice = await registerUser('alice@together.pl', 'Alicja');
    const bob = await registerUser('bob@together.pl', 'Bartek');

    const pastIso = new Date(Date.now() - 5 * 60 * 60_000).toISOString(); // 5h ago (ended)
    const ongoingIso = new Date(Date.now() - 30 * 60_000).toISOString(); // 30 min ago
    const futureIso = new Date(Date.now() + 24 * 60 * 60_000).toISOString(); // tomorrow

    // Archived meeting created by Alice (60 min duration, started 5h ago -> ended 4h ago)
    const archivedRes = await apiRequest('/api/v1/meetings', {
      method: 'POST',
      token: alice.token,
      body: JSON.stringify({
        title: 'Poranny bieg (archiwalne)',
        mode: 'SCHEDULED',
        startsAt: pastIso,
        durationMinutes: 60,
        lat: 52.2297,
        lng: 21.0122,
        locationName: 'Park',
      }),
    });
    expect(archivedRes.status).toBe(201);
    const archivedMeeting = (await archivedRes.json()) as { id: string; isArchived: boolean };
    expect(archivedMeeting.isArchived).toBe(true);

    // Bob participated in the archived meeting
    const bobJoinArchived = await apiRequest(`/api/v1/meetings/${archivedMeeting.id}/respond`, {
      method: 'POST',
      token: bob.token,
      body: JSON.stringify({ decision: 'ACCEPTED' }),
    });
    expect(bobJoinArchived.status).toBe(200);

    // Ongoing meeting created by Bob (started 30 min ago, duration 120 min -> active!)
    const ongoingRes = await apiRequest('/api/v1/meetings', {
      method: 'POST',
      token: bob.token,
      body: JSON.stringify({
        title: 'Kawa właśnie teraz',
        mode: 'SCHEDULED',
        startsAt: ongoingIso,
        durationMinutes: 120,
        lat: 52.2297,
        lng: 21.0122,
        locationName: 'Kawiarnia',
      }),
    });
    expect(ongoingRes.status).toBe(201);
    const ongoingMeeting = (await ongoingRes.json()) as { id: string; isArchived: boolean };
    expect(ongoingMeeting.isArchived).toBe(false);

    // Future meeting created by Alice (Bob has NOT joined)
    const futureRes = await apiRequest('/api/v1/meetings', {
      method: 'POST',
      token: alice.token,
      body: JSON.stringify({
        title: 'Jutrzejszy spacer',
        mode: 'SCHEDULED',
        startsAt: futureIso,
        durationMinutes: 60,
        lat: 52.2297,
        lng: 21.0122,
        locationName: 'Bulwary',
      }),
    });
    expect(futureRes.status).toBe(201);
    const futureMeeting = (await futureRes.json()) as { id: string };

    // Default explore list -> ONLY ongoing + future (archived hidden!)
    const defaultListRes = await apiRequest('/api/v1/meetings', { token: bob.token });
    const defaultIds = ((await defaultListRes.json()) as { meetings: Array<{ id: string }> }).meetings.map(
      (m) => m.id,
    );
    expect(defaultIds).toContain(ongoingMeeting.id);
    expect(defaultIds).toContain(futureMeeting.id);
    expect(defaultIds).not.toContain(archivedMeeting.id);

    // Explore with onlyArchived=true -> ONLY archived meetings!
    const onlyArchivedRes = await apiRequest('/api/v1/meetings?onlyArchived=true', {
      token: bob.token,
    });
    const onlyArchivedIds = (
      (await onlyArchivedRes.json()) as { meetings: Array<{ id: string }> }
    ).meetings.map((m) => m.id);
    expect(onlyArchivedIds).toEqual([archivedMeeting.id]);

    // Explore with includeArchived=true -> includes archived too!
    const withArchivedRes = await apiRequest('/api/v1/meetings?includeArchived=true', {
      token: bob.token,
    });
    const withArchivedIds = (
      (await withArchivedRes.json()) as { meetings: Array<{ id: string }> }
    ).meetings.map((m) => m.id);
    expect(withArchivedIds).toContain(archivedMeeting.id);
    expect(withArchivedIds).toContain(ongoingMeeting.id);
    expect(withArchivedIds).toContain(futureMeeting.id);

    // Bob's "Moje spotkania" (participating=true) -> includes Bob's created ongoing meeting AND Alice's archived meeting Bob joined, NOT Alice's future meeting Bob didn't join!
    const bobParticipatingRes = await apiRequest(
      '/api/v1/meetings?participating=true&includeArchived=true',
      { token: bob.token },
    );
    const bobParticipatingIds = (
      (await bobParticipatingRes.json()) as { meetings: Array<{ id: string }> }
    ).meetings.map((m) => m.id);
    expect(bobParticipatingIds).toContain(ongoingMeeting.id);
    expect(bobParticipatingIds).toContain(archivedMeeting.id);
    expect(bobParticipatingIds).not.toContain(futureMeeting.id);
  });

  it('allows any logged-in user to comment and tags creator and participants dynamically', async () => {
    const creator = await registerUser('founder@together.pl', 'Maja');
    const participant = await registerUser('member@together.pl', 'Kamil');
    const visitor = await registerUser('visitor@together.pl', 'Zosia');

    const createRes = await apiRequest('/api/v1/meetings', {
      method: 'POST',
      token: creator.token,
      body: JSON.stringify({
        title: 'Planszówki w parku',
        mode: 'NOW',
        lat: 52.2297,
        lng: 21.0122,
        locationName: 'Pole Mokotowskie',
      }),
    });
    expect(createRes.status).toBe(201);
    const meeting = (await createRes.json()) as { id: string };

    // Anonymous user cannot post a comment -> 401
    const unauthRes = await apiRequest(`/api/v1/meetings/${meeting.id}/comments`, {
      method: 'POST',
      body: JSON.stringify({ content: 'Hej!' }),
    });
    expect(unauthRes.status).toBe(401);

    // Creator comments -> tagged CREATOR
    const creatorCommentRes = await apiRequest(`/api/v1/meetings/${meeting.id}/comments`, {
      method: 'POST',
      token: creator.token,
      body: JSON.stringify({ content: 'Siedzę na ławce przy stawie!' }),
    });
    expect(creatorCommentRes.status).toBe(201);
    expect(((await creatorCommentRes.json()) as { authorRole: string }).authorRole).toBe('CREATOR');

    // Kamil comments BEFORE joining -> initially NONE
    const kamilCommentRes = await apiRequest(`/api/v1/meetings/${meeting.id}/comments`, {
      method: 'POST',
      token: participant.token,
      body: JSON.stringify({ content: 'Czy można przynieść własną grę?' }),
    });
    expect(kamilCommentRes.status).toBe(201);
    expect(((await kamilCommentRes.json()) as { authorRole: string }).authorRole).toBe('NONE');

    // Zosia comments (logged in, not joining) -> NONE
    const zosiaCommentRes = await apiRequest(`/api/v1/meetings/${meeting.id}/comments`, {
      method: 'POST',
      token: visitor.token,
      body: JSON.stringify({ content: 'Fajna inicjatywa, może następnym razem!' }),
    });
    expect(zosiaCommentRes.status).toBe(201);
    expect(((await zosiaCommentRes.json()) as { authorRole: string }).authorRole).toBe('NONE');

    // Kamil accepts the meeting -> his comment now dynamically gets PARTICIPANT role
    await apiRequest(`/api/v1/meetings/${meeting.id}/respond`, {
      method: 'POST',
      token: participant.token,
      body: JSON.stringify({ decision: 'ACCEPTED' }),
    });

    const detailsRes = await apiRequest(`/api/v1/meetings/${meeting.id}`);
    expect(detailsRes.status).toBe(200);
    const details = (await detailsRes.json()) as {
      comments: Array<{ authorName: string; authorRole: string; content: string }>;
    };

    expect(details.comments).toHaveLength(3);
    expect(details.comments[0]).toMatchObject({ authorName: 'Maja', authorRole: 'CREATOR' });
    expect(details.comments[1]).toMatchObject({ authorName: 'Kamil', authorRole: 'PARTICIPANT' });
    expect(details.comments[2]).toMatchObject({ authorName: 'Zosia', authorRole: 'NONE' });
  });

  it('supports user panel: name/nickname display modes, immutable email, password change, and avatar upload/delete', async () => {
    const krystian = await registerUser('krystian@together.pl', 'Krystian', 'OldPass123!', {
      lastName: 'Kowalski',
      nickname: 'Krisu',
      displayNameMode: 'FIRST_NAME_AND_NICKNAME',
    });
    expect(krystian.user.displayName).toBe('Krystian (Krisu)');

    // Create a meeting and comment -> both show "Krystian (Krisu)"
    const mRes = await apiRequest('/api/v1/meetings', {
      method: 'POST',
      token: krystian.token,
      body: JSON.stringify({
        title: 'Spacer wieczorny',
        mode: 'NOW',
        lat: 52.2297,
        lng: 21.0122,
        locationName: 'Park Saski',
      }),
    });
    const meeting = (await mRes.json()) as { id: string; creatorName: string };
    expect(meeting.creatorName).toBe('Krystian (Krisu)');

    await apiRequest(`/api/v1/meetings/${meeting.id}/comments`, {
      method: 'POST',
      token: krystian.token,
      body: JSON.stringify({ content: 'Czekam przy wejściu!' }),
    });

    // Switch displayNameMode to NICKNAME -> "Krisu", email stays unchanged
    const patchNick = await apiRequest('/api/v1/users/me/profile', {
      method: 'PATCH',
      token: krystian.token,
      body: JSON.stringify({
        firstName: 'Krystian',
        lastName: 'Kowalski',
        nickname: 'Krisu',
        displayNameMode: 'NICKNAME',
      }),
    });
    expect(patchNick.status).toBe(200);
    const updatedUser = (await patchNick.json()) as { displayName: string; email: string };
    expect(updatedUser.displayName).toBe('Krisu');
    expect(updatedUser.email).toBe('krystian@together.pl');

    // Meeting creatorName and comment authorName reflect updated displayName
    const detailsRes = await apiRequest(`/api/v1/meetings/${meeting.id}`);
    const details = (await detailsRes.json()) as {
      creatorName: string;
      comments: Array<{ authorName: string; authorAvatarUrl: string | null }>;
    };
    expect(details.creatorName).toBe('Krisu');
    expect(details.comments[0]?.authorName).toBe('Krisu');
    expect(details.comments[0]?.authorAvatarUrl).toBeNull();

    // Upload valid 1x1 PNG avatar
    const tinyPngDataUrl =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=';
    const uploadRes = await apiRequest('/api/v1/users/me/avatar', {
      method: 'PUT',
      token: krystian.token,
      body: JSON.stringify({ dataUrl: tinyPngDataUrl }),
    });
    expect(uploadRes.status).toBe(200);
    const withAvatar = (await uploadRes.json()) as { avatarUrl: string | null };
    expect(withAvatar.avatarUrl).toMatch(/^\/api\/v1\/users\/.+\/avatar\?v=/);

    const binaryRes = await apiRequest(withAvatar.avatarUrl!);
    expect(binaryRes.status).toBe(200);
    expect(binaryRes.headers.get('Content-Type')).toBe('image/png');

    // Delete avatar -> avatarUrl becomes null and binary endpoint returns 404
    const deleteRes = await apiRequest('/api/v1/users/me/avatar', {
      method: 'DELETE',
      token: krystian.token,
    });
    expect(deleteRes.status).toBe(200);
    expect(((await deleteRes.json()) as { avatarUrl: string | null }).avatarUrl).toBeNull();

    const missingAvatarRes = await apiRequest(withAvatar.avatarUrl!);
    expect(missingAvatarRes.status).toBe(404);

    // Change password: wrong current password -> 400
    const badPwRes = await apiRequest('/api/v1/users/me/password', {
      method: 'POST',
      token: krystian.token,
      body: JSON.stringify({
        currentPassword: 'WrongPassword!',
        newPassword: 'NewPassword456!',
        confirmPassword: 'NewPassword456!',
      }),
    });
    expect(badPwRes.status).toBe(400);

    // Valid password change -> 200, old password rejected, new password works
    const goodPwRes = await apiRequest('/api/v1/users/me/password', {
      method: 'POST',
      token: krystian.token,
      body: JSON.stringify({
        currentPassword: 'OldPass123!',
        newPassword: 'NewPassword456!',
        confirmPassword: 'NewPassword456!',
      }),
    });
    expect(goodPwRes.status).toBe(200);

    const oldLogin = await apiRequest('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'krystian@together.pl', password: 'OldPass123!' }),
    });
    expect(oldLogin.status).toBe(401);

    const newLogin = await apiRequest('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'krystian@together.pl', password: 'NewPassword456!' }),
    });
    expect(newLogin.status).toBe(200);
  });

  it('filters meetings by category and respects user notificationCategories preferences', async () => {
    const creator = await registerUser('cat-creator@together.pl', 'Adam');
    await verifyUserEmail('cat-creator@together.pl');
    const sportFan = await registerUser('sport@together.pl', 'Borys');
    const allFan = await registerUser('all@together.pl', 'Celina');

    // Sport fan wants only SPORT notifications
    await apiRequest('/api/v1/users/me/settings', {
      method: 'PATCH',
      token: sportFan.token,
      body: JSON.stringify({
        notificationsEnabled: true,
        notificationRadiusKm: 10,
        notificationCategories: ['SPORT'],
        homeLat: 52.2297,
        homeLng: 21.0122,
        homeLocationLabel: 'Warszawa',
      }),
    });

    // All fan wants all categories (empty array)
    await apiRequest('/api/v1/users/me/settings', {
      method: 'PATCH',
      token: allFan.token,
      body: JSON.stringify({
        notificationsEnabled: true,
        notificationRadiusKm: 10,
        notificationCategories: [],
        homeLat: 52.2297,
        homeLng: 21.0122,
        homeLocationLabel: 'Warszawa',
      }),
    });

    // Create a COFFEE meeting -> only allFan should be notified (not sportFan!)
    const coffeeRes = await apiRequest('/api/v1/meetings', {
      method: 'POST',
      token: creator.token,
      body: JSON.stringify({
        title: 'Kawa na Mokotowie',
        mode: 'NOW',
        category: 'COFFEE',
        lat: 52.2297,
        lng: 21.0122,
        locationName: 'Kawiarnia',
      }),
    });
    expect(coffeeRes.status).toBe(201);
    const coffee = (await coffeeRes.json()) as { id: string; category: string };
    expect(coffee.category).toBe('COFFEE');

    expect(
      emailService.sent.filter((e) => e.kind === 'NEARBY_MEETING').map((e) => e.to),
    ).toEqual(['all@together.pl']);

    // Create a SPORT meeting -> BOTH sportFan and allFan should be notified
    emailService.sent.length = 0;
    const sportRes = await apiRequest('/api/v1/meetings', {
      method: 'POST',
      token: creator.token,
      body: JSON.stringify({
        title: 'Bieganie w parku',
        mode: 'NOW',
        category: 'SPORT',
        lat: 52.2297,
        lng: 21.0122,
        locationName: 'Park',
      }),
    });
    expect(sportRes.status).toBe(201);
    const sport = (await sportRes.json()) as { id: string };

    expect(
      emailService.sent
        .filter((e) => e.kind === 'NEARBY_MEETING')
        .map((e) => e.to)
        .sort(),
    ).toEqual(['all@together.pl', 'sport@together.pl']);

    // Filter list by category=SPORT -> returns only the SPORT meeting
    const filteredRes = await apiRequest('/api/v1/meetings?category=SPORT');
    const filteredIds = (
      (await filteredRes.json()) as { meetings: Array<{ id: string }> }
    ).meetings.map((m) => m.id);
    expect(filteredIds).toEqual([sport.id]);
  });

  it('allows an accepted participant to leave a meeting, reopens FULL meetings, and emails creator', async () => {
    const creator = await registerUser('leave-creator@together.pl', 'Marek');
    const first = await registerUser('leave-first@together.pl', 'Karolina');
    const second = await registerUser('leave-second@together.pl', 'Paweł');

    const createdRes = await apiRequest('/api/v1/meetings', {
      method: 'POST',
      token: creator.token,
      body: JSON.stringify({
        title: 'Spacer 1-na-1',
        mode: 'NOW',
        category: 'WALK',
        lat: 52.2297,
        lng: 21.0122,
        locationName: 'Park Saski',
        maxParticipants: 1,
      }),
    });
    const meeting = (await createdRes.json()) as { id: string };

    // First joins -> meeting is FULL
    const joinRes = await apiRequest(`/api/v1/meetings/${meeting.id}/respond`, {
      method: 'POST',
      token: first.token,
      body: JSON.stringify({ decision: 'ACCEPTED' }),
    });
    expect(((await joinRes.json()) as { status: string }).status).toBe('FULL');

    // First leaves -> meeting reopens to OPEN, acceptedCount=0, myDecision=null, creator gets PARTICIPANT_LEFT email
    const leaveRes = await apiRequest(`/api/v1/meetings/${meeting.id}/leave`, {
      method: 'POST',
      token: first.token,
    });
    expect(leaveRes.status).toBe(200);
    const afterLeave = (await leaveRes.json()) as {
      status: string;
      acceptedCount: number;
      myDecision: string | null;
    };
    expect(afterLeave.status).toBe('OPEN');
    expect(afterLeave.acceptedCount).toBe(0);
    expect(afterLeave.myDecision).toBeNull();

    const leftEmails = emailService.sent.filter((e) => e.kind === 'PARTICIPANT_LEFT');
    expect(leftEmails).toHaveLength(1);
    expect(leftEmails[0]?.to).toBe('leave-creator@together.pl');
    expect(leftEmails[0]?.subject).toContain('Karolina');

    // Second can now join the reopened meeting
    const secondJoin = await apiRequest(`/api/v1/meetings/${meeting.id}/respond`, {
      method: 'POST',
      token: second.token,
      body: JSON.stringify({ decision: 'ACCEPTED' }),
    });
    expect(secondJoin.status).toBe(200);
  });

  it('sends email verification on registration and supports full password reset flow', async () => {
    const reg = await registerUser('verify@together.pl', 'Ewa', 'InitialPass123!');
    expect((reg.user as { emailVerified?: boolean }).emailVerified).toBe(false);

    // Registration should have sent EMAIL_VERIFICATION with token link
    const verifyEmail = emailService.sent.find(
      (e) => e.kind === 'EMAIL_VERIFICATION' && e.to === 'verify@together.pl',
    );
    expect(verifyEmail).toBeDefined();
    const verifyTokenMatch = verifyEmail?.text.match(/verify-email\?token=([a-f0-9]+)/);
    expect(verifyTokenMatch?.[1]).toBeTruthy();

    // Verify email with token -> 200 and emailVerified becomes true
    const verifyRes = await apiRequest('/api/v1/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ token: verifyTokenMatch![1] }),
    });
    expect(verifyRes.status).toBe(200);

    const meRes = await apiRequest('/api/v1/auth/me', { token: reg.token });
    expect(((await meRes.json()) as { emailVerified: boolean }).emailVerified).toBe(true);

    // Reusing the same token fails -> 400
    const reuseRes = await apiRequest('/api/v1/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ token: verifyTokenMatch![1] }),
    });
    expect(reuseRes.status).toBe(400);

    // Forgot password -> 200 even for unknown email, sends PASSWORD_RESET for real user
    const unknownForgot = await apiRequest('/api/v1/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email: 'nobody@together.pl' }),
    });
    expect(unknownForgot.status).toBe(200);

    const forgotRes = await apiRequest('/api/v1/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email: 'verify@together.pl' }),
    });
    expect(forgotRes.status).toBe(200);

    const resetEmail = emailService.sent.find(
      (e) => e.kind === 'PASSWORD_RESET' && e.to === 'verify@together.pl',
    );
    const resetTokenMatch = resetEmail?.text.match(/reset-password\?token=([a-f0-9]+)/);
    expect(resetTokenMatch?.[1]).toBeTruthy();

    // Complete password reset -> old password fails, new password works
    const resetRes = await apiRequest('/api/v1/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({
        token: resetTokenMatch![1],
        newPassword: 'ResetPassword789!',
        confirmPassword: 'ResetPassword789!',
      }),
    });
    expect(resetRes.status).toBe(200);

    const oldLogin = await apiRequest('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'verify@together.pl', password: 'InitialPass123!' }),
    });
    expect(oldLogin.status).toBe(401);

    const newLogin = await apiRequest('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'verify@together.pl', password: 'ResetPassword789!' }),
    });
    expect(newLogin.status).toBe(200);
  });

  it('exposes public user profile with bio, interests, age, and meeting stats', async () => {
    const u = await registerUser('public@together.pl', 'Julia');
    await apiRequest('/api/v1/users/me/profile', {
      method: 'PATCH',
      token: u.token,
      body: JSON.stringify({
        firstName: 'Julia',
        lastName: 'Kowalska',
        nickname: 'Julka',
        displayNameMode: 'FIRST_NAME_AND_NICKNAME',
        bio: 'Lubię spacery i dobrą kawę.',
        interests: ['spacery', 'kawa', 'planszówki'],
        age: 24,
      }),
    });

    await apiRequest('/api/v1/meetings', {
      method: 'POST',
      token: u.token,
      body: JSON.stringify({
        title: 'Kawa na starówce',
        mode: 'NOW',
        category: 'COFFEE',
        lat: 52.2297,
        lng: 21.0122,
        locationName: 'Stare Miasto',
      }),
    });

    const pubRes = await apiRequest(`/api/v1/users/${u.user.id}/profile`);
    expect(pubRes.status).toBe(200);
    const pub = (await pubRes.json()) as {
      displayName: string;
      bio: string;
      interests: string[];
      age: number;
      hostedCount: number;
    };
    expect(pub.displayName).toBe('Julia (Julka)');
    expect(pub.bio).toBe('Lubię spacery i dobrą kawę.');
    expect(pub.interests).toEqual(['spacery', 'kawa', 'planszówki']);
    expect(pub.age).toBe(24);
    expect(pub.hostedCount).toBe(1);
  });

  it('supports reporting content and bidirectional user blocking across meetings, comments, and notifications', async () => {
    const alice = await registerUser('safe-alice@together.pl', 'Alicja');
    const bob = await registerUser('safe-bob@together.pl', 'Bartek');

    // Bob enables nearby notifications at Warsaw
    await apiRequest('/api/v1/users/me/settings', {
      method: 'PATCH',
      token: bob.token,
      body: JSON.stringify({
        notificationsEnabled: true,
        notificationRadiusKm: 10,
        homeLat: 52.2297,
        homeLng: 21.0122,
        homeLocationLabel: 'Warszawa',
      }),
    });

    // Alice creates a meeting and comments
    const mRes = await apiRequest('/api/v1/meetings', {
      method: 'POST',
      token: alice.token,
      body: JSON.stringify({
        title: 'Spacer nad Wisłą',
        mode: 'NOW',
        category: 'WALK',
        lat: 52.2297,
        lng: 21.0122,
        locationName: 'Bulwary',
      }),
    });
    const meeting = (await mRes.json()) as { id: string };

    await apiRequest(`/api/v1/meetings/${meeting.id}/comments`, {
      method: 'POST',
      token: alice.token,
      body: JSON.stringify({ content: 'Czekam przy schodkach' }),
    });

    // Bob reports the meeting -> 201
    const reportRes = await apiRequest('/api/v1/safety/reports', {
      method: 'POST',
      token: bob.token,
      body: JSON.stringify({
        targetType: 'MEETING',
        targetId: meeting.id,
        reason: 'SPAM',
        details: 'Wygląda na reklamę',
      }),
    });
    expect(reportRes.status).toBe(201);

    // Bob blocks Alice
    const blockRes = await apiRequest(`/api/v1/safety/blocks/${alice.user.id}`, {
      method: 'POST',
      token: bob.token,
    });
    expect(blockRes.status).toBe(200);

    // Blocked list includes Alice
    const blocksList = await apiRequest('/api/v1/safety/blocks', { token: bob.token });
    expect(blocksList.status).toBe(200);
    const blocks = (await blocksList.json()) as { blocks: Array<{ userId: string }> };
    expect(blocks.blocks.map((b) => b.userId)).toEqual([alice.user.id]);

    // Bob no longer sees Alice's meeting in listing
    const listForBob = await apiRequest('/api/v1/meetings', { token: bob.token });
    const listData = (await listForBob.json()) as { meetings: Array<{ id: string }> };
    expect(listData.meetings.some((m) => m.id === meeting.id)).toBe(false);

    // Bob cannot join Alice's meeting (400 USER_BLOCKED) and doesn't see her comments
    const joinBlocked = await apiRequest(`/api/v1/meetings/${meeting.id}/respond`, {
      method: 'POST',
      token: bob.token,
      body: JSON.stringify({ decision: 'ACCEPTED' }),
    });
    expect(joinBlocked.status).toBe(400);

    const detailsForBob = await apiRequest(`/api/v1/meetings/${meeting.id}`, { token: bob.token });
    const detailsData = (await detailsForBob.json()) as { comments: Array<{ id: string }> };
    expect(detailsData.comments).toHaveLength(0);

    // Alice creates another nearby meeting -> Bob should NOT receive a nearby email
    emailService.sent.length = 0;
    await apiRequest('/api/v1/meetings', {
      method: 'POST',
      token: alice.token,
      body: JSON.stringify({
        title: 'Drugie spotkanie Alicji',
        mode: 'NOW',
        category: 'COFFEE',
        lat: 52.2297,
        lng: 21.0122,
        locationName: 'Centrum',
      }),
    });
    expect(
      emailService.sent.filter((e) => e.kind === 'NEARBY_MEETING' && e.to === 'safe-bob@together.pl'),
    ).toHaveLength(0);

    // Bob unblocks Alice -> meetings & comments visible again
    const unblockRes = await apiRequest(`/api/v1/safety/blocks/${alice.user.id}`, {
      method: 'DELETE',
      token: bob.token,
    });
    expect(unblockRes.status).toBe(200);

    const listAfterUnblock = await apiRequest('/api/v1/meetings', { token: bob.token });
    const afterData = (await listAfterUnblock.json()) as { meetings: Array<{ id: string }> };
    expect(afterData.meetings.some((m) => m.id === meeting.id)).toBe(true);
  });

  it('allows attendees to endorse each other after an archived meeting and updates public profile badges', async () => {
    const host = await registerUser('endorse-host@together.pl', 'Marek');
    const guest = await registerUser('endorse-guest@together.pl', 'Ola');
    const outsider = await registerUser('endorse-outsider@together.pl', 'Tomek');

    // Create an already-archived meeting (started 3 hours ago, duration 60 min)
    const pastStart = new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString();
    const mRes = await apiRequest('/api/v1/meetings', {
      method: 'POST',
      token: host.token,
      body: JSON.stringify({
        title: 'Planszówki wczoraj',
        mode: 'SCHEDULED',
        category: 'BOARD_GAMES',
        startsAt: pastStart,
        durationMinutes: 60,
        lat: 52.2297,
        lng: 21.0122,
        locationName: 'Klub Gier',
      }),
    });
    const meeting = (await mRes.json()) as { id: string; isArchived: boolean };
    expect(meeting.isArchived).toBe(true);

    // Guest joins (marks attendance)
    await apiRequest(`/api/v1/meetings/${meeting.id}/respond`, {
      method: 'POST',
      token: guest.token,
      body: JSON.stringify({ decision: 'ACCEPTED' }),
    });

    // Outsider cannot endorse -> 403
    const outsiderRes = await apiRequest(`/api/v1/meetings/${meeting.id}/endorse`, {
      method: 'POST',
      token: outsider.token,
      body: JSON.stringify({ toUserId: host.user.id }),
    });
    expect(outsiderRes.status).toBe(403);

    // Guest endorses host -> 200 and appears in myEndorsedUserIds
    const endorseRes = await apiRequest(`/api/v1/meetings/${meeting.id}/endorse`, {
      method: 'POST',
      token: guest.token,
      body: JSON.stringify({ toUserId: host.user.id }),
    });
    expect(endorseRes.status).toBe(200);
    const updated = (await endorseRes.json()) as { myEndorsedUserIds: string[] };
    expect(updated.myEndorsedUserIds).toEqual([host.user.id]);

    // Host's public profile now shows endorsementsCount=1 and badge "Sprawdzony organizator"
    const hostProfileRes = await apiRequest(`/api/v1/users/${host.user.id}/profile`);
    const hostProfile = (await hostProfileRes.json()) as {
      endorsementsCount: number;
      badges: string[];
    };
    expect(hostProfile.endorsementsCount).toBe(1);
    expect(hostProfile.badges).toContain('Sprawdzony organizator');
  });

  it('emails organizer and accepted participants on new comments respecting commentNotificationsEnabled', async () => {
    const host = await registerUser('comm-host@together.pl', 'Anna');
    const p1 = await registerUser('comm-p1@together.pl', 'Piotr');
    const p2 = await registerUser('comm-p2@together.pl', 'Kasia');

    // Kasia opts out of comment notifications
    await apiRequest('/api/v1/users/me/settings', {
      method: 'PATCH',
      token: p2.token,
      body: JSON.stringify({
        notificationsEnabled: true,
        commentNotificationsEnabled: false,
        notificationRadiusKm: 10,
        homeLat: 52.23,
        homeLng: 21.01,
        homeLocationLabel: 'Warszawa',
      }),
    });

    const mRes = await apiRequest('/api/v1/meetings', {
      method: 'POST',
      token: host.token,
      body: JSON.stringify({
        title: 'Kawa na Powiślu',
        mode: 'NOW',
        category: 'COFFEE',
        lat: 52.23,
        lng: 21.01,
        locationName: 'Powiśle',
      }),
    });
    const meeting = (await mRes.json()) as { id: string };

    await apiRequest(`/api/v1/meetings/${meeting.id}/respond`, {
      method: 'POST',
      token: p1.token,
      body: JSON.stringify({ decision: 'ACCEPTED' }),
    });
    await apiRequest(`/api/v1/meetings/${meeting.id}/respond`, {
      method: 'POST',
      token: p2.token,
      body: JSON.stringify({ decision: 'ACCEPTED' }),
    });

    emailService.sent.length = 0;

    // Piotr posts a comment -> Anna gets NEW_COMMENT, Piotr (author) & Kasia (opted out) do not
    const cRes = await apiRequest(`/api/v1/meetings/${meeting.id}/comments`, {
      method: 'POST',
      token: p1.token,
      body: JSON.stringify({ content: 'Będę za 5 minut!' }),
    });
    expect(cRes.status).toBe(201);

    const commentEmails = emailService.sent.filter((e) => e.kind === 'NEW_COMMENT');
    expect(commentEmails.map((e) => e.to)).toEqual(['comm-host@together.pl']);
    expect(commentEmails[0]?.text).toContain('Będę za 5 minut!');
  });

  it('sends 1h meeting reminders once to creator and accepted participants', async () => {
    const host = await registerUser('rem-host@together.pl', 'Marek');
    const guest = await registerUser('rem-guest@together.pl', 'Beata');

    const now = new Date('2026-12-10T12:00:00.000Z');
    const in45Min = new Date(now.getTime() + 45 * 60_000).toISOString();
    const in3Hours = new Date(now.getTime() + 180 * 60_000).toISOString();

    const soonRes = await apiRequest('/api/v1/meetings', {
      method: 'POST',
      token: host.token,
      body: JSON.stringify({
        title: 'Bieganie w parku',
        mode: 'SCHEDULED',
        category: 'SPORT',
        startsAt: in45Min,
        lat: 52.23,
        lng: 21.01,
        locationName: 'Park Skaryszewski',
      }),
    });
    const soonMeeting = (await soonRes.json()) as { id: string };

    await apiRequest(`/api/v1/meetings/${soonMeeting.id}/respond`, {
      method: 'POST',
      token: guest.token,
      body: JSON.stringify({ decision: 'ACCEPTED' }),
    });

    // Meeting 3 hours from now should NOT trigger a reminder yet
    await apiRequest('/api/v1/meetings', {
      method: 'POST',
      token: host.token,
      body: JSON.stringify({
        title: 'Wieczorna kolacja',
        mode: 'SCHEDULED',
        category: 'COFFEE',
        startsAt: in3Hours,
        lat: 52.23,
        lng: 21.01,
        locationName: 'Śródmieście',
      }),
    });

    emailService.sent.length = 0;

    const firstRun = await sendUpcomingMeetingReminders({
      db: createDb(db),
      emailService,
      appUrl: env.APP_URL!,
      now,
    });
    expect(firstRun).toEqual({ meetingsReminded: 1, emailsSent: 2 });
    expect(
      emailService.sent
        .filter((e) => e.kind === 'MEETING_REMINDER')
        .map((e) => e.to)
        .sort(),
    ).toEqual(['rem-guest@together.pl', 'rem-host@together.pl']);

    // Second run is idempotent -> 0 new emails
    emailService.sent.length = 0;
    const secondRun = await sendUpcomingMeetingReminders({
      db: createDb(db),
      emailService,
      appUrl: env.APP_URL!,
      now,
    });
    expect(secondRun).toEqual({ meetingsReminded: 0, emailsSent: 0 });
  });

  it('restricts private meeting chat strictly to creator and accepted participants', async () => {
    const host = await registerUser('chat-host@together.pl', 'Marek');
    const participant = await registerUser('chat-guest@together.pl', 'Zuzia');
    const outsider = await registerUser('chat-outsider@together.pl', 'Janek');

    const mRes = await apiRequest('/api/v1/meetings', {
      method: 'POST',
      token: host.token,
      body: JSON.stringify({
        title: 'Kawa na Mokotowie',
        mode: 'NOW',
        category: 'COFFEE',
        lat: 52.2,
        lng: 21.02,
        locationName: 'Mokotów',
      }),
    });
    const meeting = (await mRes.json()) as { id: string };

    await apiRequest(`/api/v1/meetings/${meeting.id}/respond`, {
      method: 'POST',
      token: participant.token,
      body: JSON.stringify({ decision: 'ACCEPTED' }),
    });

    // Anonymous -> 401
    expect((await apiRequest(`/api/v1/meetings/${meeting.id}/chat`)).status).toBe(401);

    // Outsider -> 403 on GET & POST
    expect(
      (await apiRequest(`/api/v1/meetings/${meeting.id}/chat`, { token: outsider.token })).status,
    ).toBe(403);
    expect(
      (
        await apiRequest(`/api/v1/meetings/${meeting.id}/chat`, {
          method: 'POST',
          token: outsider.token,
          body: JSON.stringify({ content: 'Hej?' }),
        })
      ).status,
    ).toBe(403);

    // Host & participant can exchange messages
    const m1 = await apiRequest(`/api/v1/meetings/${meeting.id}/chat`, {
      method: 'POST',
      token: host.token,
      body: JSON.stringify({ content: 'Siedzę przy oknie w niebieskiej kurtce!' }),
    });
    expect(m1.status).toBe(201);

    const m2 = await apiRequest(`/api/v1/meetings/${meeting.id}/chat`, {
      method: 'POST',
      token: participant.token,
      body: JSON.stringify({ content: 'Super, jestem za 3 minuty!' }),
    });
    expect(m2.status).toBe(201);

    const listRes = await apiRequest(`/api/v1/meetings/${meeting.id}/chat`, {
      token: participant.token,
    });
    expect(listRes.status).toBe(200);
    const list = (await listRes.json()) as {
      messages: Array<{ authorName: string; isCreator: boolean; content: string }>;
    };
    expect(list.messages).toHaveLength(2);
    expect(list.messages[0]).toMatchObject({ authorName: 'Marek', isCreator: true });
    expect(list.messages[1]).toMatchObject({ authorName: 'Zuzia', isCreator: false });
  });

  it('lets accepted participants set and clear live arrival statuses', async () => {
    const host = await registerUser('arr-host@together.pl', 'Marek');
    const guest = await registerUser('arr-guest@together.pl', 'Daria');
    const outsider = await registerUser('arr-out@together.pl', 'Kuba');

    const mRes = await apiRequest('/api/v1/meetings', {
      method: 'POST',
      token: host.token,
      body: JSON.stringify({
        title: 'Szybki spacer teraz',
        mode: 'NOW',
        category: 'WALK',
        lat: 52.23,
        lng: 21.01,
        locationName: 'Park',
      }),
    });
    const meeting = (await mRes.json()) as { id: string };

    // Outsider cannot set status -> 403
    const forbiddenRes = await apiRequest(`/api/v1/meetings/${meeting.id}/arrival-status`, {
      method: 'PATCH',
      token: outsider.token,
      body: JSON.stringify({ status: 'ON_THE_WAY', etaMinutes: 10 }),
    });
    expect(forbiddenRes.status).toBe(403);

    // Guest joins and sets ON_THE_WAY (10 min)
    await apiRequest(`/api/v1/meetings/${meeting.id}/respond`, {
      method: 'POST',
      token: guest.token,
      body: JSON.stringify({ decision: 'ACCEPTED' }),
    });

    const onWayRes = await apiRequest(`/api/v1/meetings/${meeting.id}/arrival-status`, {
      method: 'PATCH',
      token: guest.token,
      body: JSON.stringify({ status: 'ON_THE_WAY', etaMinutes: 10 }),
    });
    expect(onWayRes.status).toBe(200);
    const onWay = (await onWayRes.json()) as {
      participants: Array<{
        userId: string;
        arrivalStatus: string | null;
        arrivalEtaMinutes: number | null;
      }>;
    };
    expect(onWay.participants[0]).toMatchObject({
      userId: guest.user.id,
      arrivalStatus: 'ON_THE_WAY',
      arrivalEtaMinutes: 10,
    });

    // Guest updates to ARRIVED (etaMinutes cleared)
    const arrivedRes = await apiRequest(`/api/v1/meetings/${meeting.id}/arrival-status`, {
      method: 'PATCH',
      token: guest.token,
      body: JSON.stringify({ status: 'ARRIVED' }),
    });
    expect(arrivedRes.status).toBe(200);
    const arrived = (await arrivedRes.json()) as {
      participants: Array<{
        arrivalStatus: string | null;
        arrivalEtaMinutes: number | null;
      }>;
    };
    expect(arrived.participants[0]).toMatchObject({
      arrivalStatus: 'ARRIVED',
      arrivalEtaMinutes: null,
    });
  });

  it('searches meetings case-insensitively by title, description, location, and creator', async () => {
    const host = await registerUser('search-host@together.pl', 'Sylwia');

    await apiRequest('/api/v1/meetings', {
      method: 'POST',
      token: host.token,
      body: JSON.stringify({
        title: 'Siatkówka plażowa',
        description: 'Gramy na boisku nad Wisłą',
        mode: 'NOW',
        category: 'SPORT',
        lat: 52.23,
        lng: 21.01,
        locationName: 'Plaża Poniatówka, Warszawa',
      }),
    });

    await apiRequest('/api/v1/meetings', {
      method: 'POST',
      token: host.token,
      body: JSON.stringify({
        title: 'Kawa specialty',
        description: 'Spokojna rozmowa o książkach',
        mode: 'NOW',
        category: 'COFFEE',
        lat: 50.06,
        lng: 19.94,
        locationName: 'Kazimierz, Kraków',
      }),
    });

    const krakowRes = await apiRequest('/api/v1/meetings?q=krak%C3%B3w');
    const krakow = (await krakowRes.json()) as { meetings: Array<{ title: string }> };
    expect(krakow.meetings.map((m) => m.title)).toEqual(['Kawa specialty']);

    const sportRes = await apiRequest('/api/v1/meetings?q=SIATK%C3%93WKA');
    const sport = (await sportRes.json()) as { meetings: Array<{ title: string }> };
    expect(sport.meetings.map((m) => m.title)).toEqual(['Siatkówka plażowa']);
  });

  it('supports waitlist on FULL meetings and emails waitlisted users when a spot reopens', async () => {
    const host = await registerUser('wl-host@together.pl', 'Marek');
    const p1 = await registerUser('wl-p1@together.pl', 'Ola');
    const p2 = await registerUser('wl-p2@together.pl', 'Krzysiek');

    const mRes = await apiRequest('/api/v1/meetings', {
      method: 'POST',
      token: host.token,
      body: JSON.stringify({
        title: 'Kawa 1-na-1',
        mode: 'NOW',
        category: 'COFFEE',
        lat: 52.23,
        lng: 21.01,
        locationName: 'Mokotów',
        maxParticipants: 1,
      }),
    });
    const meeting = (await mRes.json()) as { id: string };

    // Ola takes the only spot -> FULL
    await apiRequest(`/api/v1/meetings/${meeting.id}/respond`, {
      method: 'POST',
      token: p1.token,
      body: JSON.stringify({ decision: 'ACCEPTED' }),
    });

    // Krzysiek joins waitlist -> waitlistCount=1, isOnWaitlist=true
    const wlRes = await apiRequest(`/api/v1/meetings/${meeting.id}/waitlist`, {
      method: 'POST',
      token: p2.token,
    });
    expect(wlRes.status).toBe(200);
    const wlDetails = (await wlRes.json()) as { waitlistCount: number; isOnWaitlist: boolean };
    expect(wlDetails).toMatchObject({ waitlistCount: 1, isOnWaitlist: true });

    // Ola leaves -> meeting reopens -> Krzysiek gets WAITLIST_SPOT_OPEN email
    emailService.sent.length = 0;
    const leaveRes = await apiRequest(`/api/v1/meetings/${meeting.id}/leave`, {
      method: 'POST',
      token: p1.token,
    });
    expect(leaveRes.status).toBe(200);

    const spotEmails = emailService.sent.filter((e) => e.kind === 'WAITLIST_SPOT_OPEN');
    expect(spotEmails.map((e) => e.to)).toEqual(['wl-p2@together.pl']);

    // Krzysiek now joins -> automatically removed from waitlist
    const joinRes = await apiRequest(`/api/v1/meetings/${meeting.id}/respond`, {
      method: 'POST',
      token: p2.token,
      body: JSON.stringify({ decision: 'ACCEPTED' }),
    });
    expect(joinRes.status).toBe(200);
    const afterJoin = (await joinRes.json()) as { waitlistCount: number; isOnWaitlist: boolean };
    expect(afterJoin).toMatchObject({ waitlistCount: 0, isOnWaitlist: false });
  });

  it('exposes Google OAuth status, initiates CSRF-protected redirect, and validates callback state', async () => {
    // Disabled when GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET are absent
    const disabledStatus = await apiRequest('/api/v1/auth/google/status');
    expect(disabledStatus.status).toBe(200);
    expect(await disabledStatus.json()).toEqual({ enabled: false });

    const disabledStart = await apiRequest('/api/v1/auth/google');
    expect(disabledStart.status).toBe(503);

    // Enable Google OAuth credentials in env
    env.GOOGLE_CLIENT_ID = 'test-google-client-id.apps.googleusercontent.com';
    env.GOOGLE_CLIENT_SECRET = 'test-google-client-secret';

    const enabledStatus = await apiRequest('/api/v1/auth/google/status');
    expect(enabledStatus.status).toBe(200);
    expect(await enabledStatus.json()).toEqual({ enabled: true });

    // Start OAuth flow -> 302 redirect to Google with CSRF state cookie
    const startRes = await apiRequest('/api/v1/auth/google');
    expect(startRes.status).toBe(302);
    const location = startRes.headers.get('Location');
    expect(location).toBeTruthy();
    const redirectUrl = new URL(location!);
    expect(redirectUrl.origin + redirectUrl.pathname).toBe(
      'https://accounts.google.com/o/oauth2/v2/auth',
    );
    expect(redirectUrl.searchParams.get('client_id')).toBe(env.GOOGLE_CLIENT_ID);
    expect(redirectUrl.searchParams.get('state')).toBeTruthy();
    expect(startRes.headers.get('Set-Cookie')).toContain('together_oauth_state=');

    // Callback with mismatched state -> 400 INVALID_OAUTH_STATE
    const badCallback = await apiRequest(
      '/api/v1/auth/google/callback?code=fake-code&state=wrong-state',
      {
        headers: { Cookie: 'together_oauth_state=different-state' },
      },
    );
    expect(badCallback.status).toBe(400);
  });

  it('emails accepted participants once with MEETING_CANCELLED when creator cancels a meeting', async () => {
    const host = await registerUser('canc-host@together.pl', 'Marek');
    const p1 = await registerUser('canc-p1@together.pl', 'Ola');
    const p2 = await registerUser('canc-p2@together.pl', 'Paweł');
    const rejected = await registerUser('canc-rej@together.pl', 'Tomek');

    const mRes = await apiRequest('/api/v1/meetings', {
      method: 'POST',
      token: host.token,
      body: JSON.stringify({
        title: 'Bieganie w sobotę',
        mode: 'SCHEDULED',
        category: 'SPORT',
        startsAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
        lat: 52.23,
        lng: 21.01,
        locationName: 'Park Skaryszewski',
      }),
    });
    const meeting = (await mRes.json()) as { id: string };

    await apiRequest(`/api/v1/meetings/${meeting.id}/respond`, {
      method: 'POST',
      token: p1.token,
      body: JSON.stringify({ decision: 'ACCEPTED' }),
    });
    await apiRequest(`/api/v1/meetings/${meeting.id}/respond`, {
      method: 'POST',
      token: p2.token,
      body: JSON.stringify({ decision: 'ACCEPTED' }),
    });
    await apiRequest(`/api/v1/meetings/${meeting.id}/respond`, {
      method: 'POST',
      token: rejected.token,
      body: JSON.stringify({ decision: 'REJECTED' }),
    });

    emailService.sent.length = 0;

    // Cancel meeting -> Ola & Paweł get MEETING_CANCELLED; Marek (host) & Tomek (rejected) do not
    const delRes = await apiRequest(`/api/v1/meetings/${meeting.id}`, {
      method: 'DELETE',
      token: host.token,
    });
    expect(delRes.status).toBe(200);

    const cancelEmails = emailService.sent.filter((e) => e.kind === 'MEETING_CANCELLED');
    expect(cancelEmails.map((e) => e.to).sort()).toEqual([
      'canc-p1@together.pl',
      'canc-p2@together.pl',
    ]);
    expect(cancelEmails[0]?.subject).toContain('Bieganie w sobotę');

    // Second cancel call is idempotent -> no duplicate emails
    emailService.sent.length = 0;
    const secondDel = await apiRequest(`/api/v1/meetings/${meeting.id}`, {
      method: 'DELETE',
      token: host.token,
    });
    expect(secondDel.status).toBe(200);
    expect(emailService.sent.filter((e) => e.kind === 'MEETING_CANCELLED')).toHaveLength(0);
  });

  it('never uses real SMTP in local dev and enables GmailSmtpEmailService only in production', () => {
    const appDb = createDb(db);
    const prodEnv: Env = {
      DB: db,
      JWT_SECRET: 'secret',
      APP_URL: 'https://together-pl.krywa5.workers.dev',
      EMAIL_PROVIDER: 'gmail-smtp',
      GMAIL_USER: 'sender@gmail.com',
      GMAIL_APP_PASS: 'abcd efgh ijkl mnop',
      GMAIL_FROM_NAME: 'together.pl',
    };

    // Production URL + gmail-smtp + credentials -> real GmailSmtpEmailService
    expect(
      createEmailService(prodEnv, appDb, 'https://together-pl.krywa5.workers.dev/api/v1/meetings'),
    ).toBeInstanceOf(GmailSmtpEmailService);

    // Localhost request URL -> ALWAYS DevEmailService, even with gmail-smtp & secrets set
    expect(
      createEmailService(prodEnv, appDb, 'http://localhost:8787/api/v1/meetings'),
    ).toBeInstanceOf(DevEmailService);

    // Localhost APP_URL (e.g. local cron) -> ALWAYS DevEmailService
    expect(
      createEmailService({ ...prodEnv, APP_URL: 'http://localhost:5173' }, appDb),
    ).toBeInstanceOf(DevEmailService);

    // Explicit EMAIL_PROVIDER=dev -> DevEmailService
    expect(
      createEmailService(
        { ...prodEnv, EMAIL_PROVIDER: 'dev' },
        appDb,
        'https://together-pl.krywa5.workers.dev/api/v1/meetings',
      ),
    ).toBeInstanceOf(DevEmailService);
  });

  it('grants ADMIN role to k.wasilewski92@gmail.com, allows editing/cancelling/hard-deleting any meeting, and emails admin on reports', async () => {
    const admin = await registerUser('k.wasilewski92@gmail.com', 'Krystian');
    const user1 = await registerUser('regular1@together.pl', 'Anna');
    const user2 = await registerUser('regular2@together.pl', 'Borys');

    expect((admin.user as { role?: string }).role).toBe('ADMIN');
    expect((user1.user as { role?: string }).role).toBe('USER');

    // Regular user creates a meeting
    const mRes = await apiRequest('/api/v1/meetings', {
      method: 'POST',
      token: user1.token,
      body: JSON.stringify({
        title: 'Spotkanie Anny',
        mode: 'NOW',
        category: 'COFFEE',
        lat: 52.23,
        lng: 21.01,
        locationName: 'Centrum',
      }),
    });
    const meeting = (await mRes.json()) as { id: string };

    // Admin joins -> participant entry carries isAdmin: true
    const joinRes = await apiRequest(`/api/v1/meetings/${meeting.id}/respond`, {
      method: 'POST',
      token: admin.token,
      body: JSON.stringify({ decision: 'ACCEPTED' }),
    });
    const joined = (await joinRes.json()) as {
      participants: Array<{ userId: string; isAdmin: boolean }>;
    };
    expect(joined.participants[0]).toMatchObject({ userId: admin.user.id, isAdmin: true });

    // Non-admin user2 cannot edit or hard-delete Anna's meeting -> 403
    const forbiddenEdit = await apiRequest(`/api/v1/meetings/${meeting.id}`, {
      method: 'PATCH',
      token: user2.token,
      body: JSON.stringify({
        title: 'Próba przejęcia',
        mode: 'NOW',
        category: 'COFFEE',
        lat: 52.23,
        lng: 21.01,
        locationName: 'Centrum',
      }),
    });
    expect(forbiddenEdit.status).toBe(403);

    const forbiddenHardDelete = await apiRequest(`/api/v1/meetings/${meeting.id}/permanent`, {
      method: 'DELETE',
      token: user2.token,
    });
    expect(forbiddenHardDelete.status).toBe(403);

    // Admin CAN edit Anna's meeting -> 200
    const adminEdit = await apiRequest(`/api/v1/meetings/${meeting.id}`, {
      method: 'PATCH',
      token: admin.token,
      body: JSON.stringify({
        title: 'Spotkanie Anny (poprawione przez admina)',
        mode: 'NOW',
        category: 'COFFEE',
        lat: 52.23,
        lng: 21.01,
        locationName: 'Centrum',
      }),
    });
    expect(adminEdit.status).toBe(200);
    expect(((await adminEdit.json()) as { title: string }).title).toBe(
      'Spotkanie Anny (poprawione przez admina)',
    );

    // User2 reports the meeting -> admin receives CONTENT_REPORTED email and can view/delete report
    emailService.sent.length = 0;
    const reportRes = await apiRequest('/api/v1/safety/reports', {
      method: 'POST',
      token: user2.token,
      body: JSON.stringify({
        targetType: 'MEETING',
        targetId: meeting.id,
        reason: 'SPAM',
        details: 'Podejrzany wpis',
      }),
    });
    expect(reportRes.status).toBe(201);
    const createdReport = (await reportRes.json()) as { id: string };

    const reportEmails = emailService.sent.filter((e) => e.kind === 'CONTENT_REPORTED');
    expect(reportEmails.map((e) => e.to)).toEqual(['k.wasilewski92@gmail.com']);
    expect(reportEmails[0]?.text).toContain('Spotkanie Anny (poprawione przez admina)');

    // Regular user cannot list reports -> 403; Admin gets list -> 200
    expect((await apiRequest('/api/v1/safety/reports', { token: user2.token })).status).toBe(403);
    const adminReportsRes = await apiRequest('/api/v1/safety/reports', { token: admin.token });
    expect(adminReportsRes.status).toBe(200);
    const adminReports = (await adminReportsRes.json()) as {
      reports: Array<{ id: string; targetSummary: string | null }>;
    };
    expect(adminReports.reports).toHaveLength(1);
    expect(adminReports.reports[0]?.targetSummary).toBe('Spotkanie Anny (poprawione przez admina)');

    // Admin resolves (deletes) report -> 200
    expect(
      (
        await apiRequest(`/api/v1/safety/reports/${createdReport.id}`, {
          method: 'DELETE',
          token: admin.token,
        })
      ).status,
    ).toBe(200);

    // Admin permanently deletes Anna's meeting -> 200 and GET returns 404
    const hardDelRes = await apiRequest(`/api/v1/meetings/${meeting.id}/permanent`, {
      method: 'DELETE',
      token: admin.token,
    });
    expect(hardDelRes.status).toBe(200);
    expect((await apiRequest(`/api/v1/meetings/${meeting.id}`)).status).toBe(404);
  });

  it('enforces a rate limit of 10 meetings per 24h per user (excluding ADMIN) and requires verified email for NEARBY_MEETING', async () => {
    const regular = await registerUser('spammer@together.pl', 'Marek');
    const neighbor = await registerUser('neighbor-check@together.pl', 'Ewa');
    const admin = await registerUser('k.wasilewski92@gmail.com', 'Krystian');

    await apiRequest('/api/v1/users/me/settings', {
      method: 'PATCH',
      token: neighbor.token,
      body: JSON.stringify({
        notificationsEnabled: true,
        notificationRadiusKm: 10,
        homeLat: 52.23,
        homeLng: 21.01,
        homeLocationLabel: 'Warszawa',
      }),
    });

    // Unverified regular user creates meeting #1 -> succeeds (201), but does NOT broadcast NEARBY_MEETING
    emailService.sent.length = 0;
    const unverifiedRes = await apiRequest('/api/v1/meetings', {
      method: 'POST',
      token: regular.token,
      body: JSON.stringify({
        title: 'Spotkanie #1',
        mode: 'NOW',
        category: 'WALK',
        lat: 52.23,
        lng: 21.01,
        locationName: 'Park',
      }),
    });
    expect(unverifiedRes.status).toBe(201);
    expect(emailService.sent.filter((e) => e.kind === 'NEARBY_MEETING')).toHaveLength(0);

    // After verifying email, meeting #2 DOES broadcast NEARBY_MEETING to neighbor
    await apiRequest('/api/v1/auth/resend-verification', {
      method: 'POST',
      token: regular.token,
    });
    await verifyUserEmail('spammer@together.pl');
    emailService.sent.length = 0;

    const verifiedRes = await apiRequest('/api/v1/meetings', {
      method: 'POST',
      token: regular.token,
      body: JSON.stringify({
        title: 'Spotkanie #2',
        mode: 'NOW',
        category: 'WALK',
        lat: 52.23,
        lng: 21.01,
        locationName: 'Park',
      }),
    });
    expect(verifiedRes.status).toBe(201);
    expect(
      emailService.sent.filter((e) => e.kind === 'NEARBY_MEETING').map((e) => e.to),
    ).toEqual(['neighbor-check@together.pl']);

    for (let i = 3; i <= 10; i += 1) {
      const res = await apiRequest('/api/v1/meetings', {
        method: 'POST',
        token: regular.token,
        body: JSON.stringify({
          title: `Spotkanie #${i}`,
          mode: 'NOW',
          category: 'WALK',
          lat: 52.23,
          lng: 21.01,
          locationName: 'Park',
        }),
      });
      expect(res.status).toBe(201);
    }

    // 11th meeting within 24h -> 429 RATE_LIMIT_EXCEEDED + Retry-After header
    const blockedRes = await apiRequest('/api/v1/meetings', {
      method: 'POST',
      token: regular.token,
      body: JSON.stringify({
        title: 'Spotkanie #11',
        mode: 'NOW',
        category: 'WALK',
        lat: 52.23,
        lng: 21.01,
        locationName: 'Park',
      }),
    });
    expect(blockedRes.status).toBe(429);
    expect(blockedRes.headers.get('Retry-After')).toBeTruthy();
    const errBody = (await blockedRes.json()) as { error: string; message: string };
    expect(errBody.error).toBe('RATE_LIMIT_EXCEEDED');
    expect(errBody.message).toContain('w ciągu doby');

    // Admin is not blocked by the daily user rate limit
    for (let i = 1; i <= 11; i += 1) {
      const res = await apiRequest('/api/v1/meetings', {
        method: 'POST',
        token: admin.token,
        body: JSON.stringify({
          title: `Admin spotkanie #${i}`,
          mode: 'NOW',
          category: 'WALK',
          lat: 52.23,
          lng: 21.01,
          locationName: 'Park',
        }),
      });
      expect(res.status).toBe(201);
    }
  });
});
