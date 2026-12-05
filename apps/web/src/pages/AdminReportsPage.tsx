import type React from 'react';
import {
  Alert,
  Badge,
  Button,
  Card,
  Container,
  Group,
  Loader,
  Paper,
  Stack,
  Text,
  Title,
} from '@mantine/core';
import {
  IconArrowLeft,
  IconCheck,
  IconExternalLink,
  IconFlag,
  IconLock,
  IconShieldCheck,
} from '@tabler/icons-react';
import { Link, useNavigate } from '@tanstack/react-router';
import { notifications } from '@mantine/notifications';
import { REPORT_REASON_OPTIONS, type ReportReason, type ReportTargetType } from '@together/shared';
import { useAdminReports, useCurrentUser, useDeleteAdminReport } from '../api/hooks';

const TARGET_TYPE_META: Record<ReportTargetType, { label: string; color: string }> = {
  MEETING: { label: 'Spotkanie', color: 'teal' },
  COMMENT: { label: 'Komentarz', color: 'blue' },
  USER: { label: 'Użytkownik', color: 'grape' },
};

const REASON_LABELS: Record<ReportReason, string> = Object.fromEntries(
  REPORT_REASON_OPTIONS.map((o) => [o.value, o.label]),
) as Record<ReportReason, string>;

const formatDatePl = (iso: string): string => {
  try {
    return new Intl.DateTimeFormat('pl-PL', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
};

export const AdminReportsPage: React.FC = () => {
  const navigate = useNavigate();
  const { data: user, isLoading: userLoading } = useCurrentUser();
  const isAdmin = user?.role === 'ADMIN';
  const { data, isLoading, error } = useAdminReports(isAdmin);
  const deleteReport = useDeleteAdminReport();

  if (userLoading) {
    return (
      <Group justify="center" py="xl">
        <Loader color="teal" />
      </Group>
    );
  }

  if (!user || !isAdmin) {
    return (
      <Container size="sm" py="xl">
        <Alert color="red" icon={<IconLock size={18} />} title="Brak dostępu">
          <Stack gap="sm">
            <Text size="sm">Panel zgłoszeń jest dostępny wyłącznie dla administratora.</Text>
            <Button component={Link} to="/" variant="light" color="teal">
              Wróć do spotkań
            </Button>
          </Stack>
        </Alert>
      </Container>
    );
  }

  const reports = data?.reports ?? [];

  const handleResolve = async (id: string) => {
    try {
      await deleteReport.mutateAsync(id);
      notifications.show({
        title: 'Zgłoszenie zamknięte',
        message: 'Usunięto zgłoszenie z kolejki moderacji.',
        color: 'teal',
      });
    } catch (err) {
      notifications.show({
        title: 'Błąd',
        message: err instanceof Error ? err.message : 'Nie udało się usunąć zgłoszenia.',
        color: 'red',
      });
    }
  };

  return (
    <Container size="md" py={{ base: 'xs', sm: 'sm' }} px={{ base: 0, sm: 'md' }}>
      <Stack gap="md">
        <Group justify="space-between" wrap="wrap">
          <Button
            component={Link}
            to="/"
            variant="subtle"
            color="gray"
            leftSection={<IconArrowLeft size={16} />}
          >
            Wróć do spotkań
          </Button>
          <Badge color="red" variant="light" size="lg" leftSection={<IconShieldCheck size={14} />}>
            Panel administratora
          </Badge>
        </Group>

        <Card p={{ base: 'md', sm: 'xl' }} shadow="sm">
          <Stack gap="md">
            <div>
              <Group gap="xs">
                <IconFlag size={22} color="var(--mantine-color-red-6)" />
                <Title order={2}>Zgłoszenia naruszeń ({reports.length})</Title>
              </Group>
              <Text size="sm" c="dimmed">
                Przeglądaj zgłoszone spotkania, komentarze i profile użytkowników. Jako administrator
                możesz edytować, anulować lub trwale usunąć dowolne spotkanie.
              </Text>
            </div>

            {isLoading ? (
              <Group justify="center" py="lg">
                <Loader color="teal" />
              </Group>
            ) : error ? (
              <Alert color="red">Nie udało się pobrać listy zgłoszeń.</Alert>
            ) : reports.length === 0 ? (
              <Paper withBorder p="xl" radius="md" ta="center">
                <Text fw={600} mb={4}>
                  Brak otwartych zgłoszeń
                </Text>
                <Text size="sm" c="dimmed">
                  Wszystko wygląda spokojnie — kolejka moderacji jest pusta.
                </Text>
              </Paper>
            ) : (
              <Stack gap="sm">
                {reports.map((report) => {
                  const typeMeta = TARGET_TYPE_META[report.targetType];
                  return (
                    <Paper key={report.id} withBorder p="md" radius="md">
                      <Stack gap="xs">
                        <Group justify="space-between" align="center" wrap="wrap">
                          <Group gap="xs">
                            <Badge color={typeMeta.color} variant="light">
                              {typeMeta.label}
                            </Badge>
                            <Badge color="red" variant="outline">
                              {REASON_LABELS[report.reason] ?? report.reason}
                            </Badge>
                          </Group>
                          <Text size="xs" c="dimmed">
                            {formatDatePl(report.createdAt)}
                          </Text>
                        </Group>

                        <Text size="sm">
                          <strong>Dotyczy:</strong>{' '}
                          {report.targetSummary ?? (
                            <Text span c="dimmed">
                              (element usunięty, ID: {report.targetId})
                            </Text>
                          )}
                        </Text>

                        {report.details && (
                          <Text size="sm" style={{ whiteSpace: 'pre-wrap' }}>
                            <strong>Opis zgłaszającego:</strong> {report.details}
                          </Text>
                        )}

                        <Text size="xs" c="dimmed">
                          Zgłaszający: <strong>{report.reporterName}</strong> (
                          {report.reporterEmail})
                        </Text>

                        <Group justify="flex-end" gap="xs" mt={4} wrap="wrap">
                          {report.targetType === 'USER' && (
                            <Button
                              size="xs"
                              variant="light"
                              color="grape"
                              leftSection={<IconExternalLink size={14} />}
                              onClick={() =>
                                void navigate({
                                  to: '/users/$userId',
                                  params: { userId: report.targetId },
                                })
                              }
                            >
                              Otwórz profil
                            </Button>
                          )}

                          {report.targetMeetingId && (
                            <Button
                              size="xs"
                              variant="light"
                              color="teal"
                              leftSection={<IconExternalLink size={14} />}
                              onClick={() =>
                                void navigate({
                                  to: '/meetings/$meetingId',
                                  params: { meetingId: report.targetMeetingId! },
                                })
                              }
                            >
                              Otwórz spotkanie
                            </Button>
                          )}

                          <Button
                            size="xs"
                            variant="subtle"
                            color="gray"
                            leftSection={<IconCheck size={14} />}
                            loading={deleteReport.isPending}
                            onClick={() => void handleResolve(report.id)}
                          >
                            Oznacz jako rozwiązane
                          </Button>
                        </Group>
                      </Stack>
                    </Paper>
                  );
                })}
              </Stack>
            )}
          </Stack>
        </Card>
      </Stack>
    </Container>
  );
};
