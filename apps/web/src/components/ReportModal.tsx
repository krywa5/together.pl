import type React from 'react';
import { useState } from 'react';
import { Button, Group, Modal, Select, Stack, Textarea } from '@mantine/core';
import { IconFlag } from '@tabler/icons-react';
import { notifications } from '@mantine/notifications';
import {
  REPORT_REASON_OPTIONS,
  type ReportReason,
  type ReportTargetType,
} from '@together/shared';
import { useCreateReport } from '../api/hooks';

export interface ReportModalProps {
  opened: boolean;
  onClose: () => void;
  targetType: ReportTargetType;
  targetId: string;
  targetLabel?: string;
}

export const ReportModal: React.FC<ReportModalProps> = ({
  opened,
  onClose,
  targetType,
  targetId,
  targetLabel,
}) => {
  const createReport = useCreateReport();
  const [reason, setReason] = useState<ReportReason>('INAPPROPRIATE');
  const [details, setDetails] = useState('');

  const handleSubmit = async () => {
    try {
      await createReport.mutateAsync({
        targetType,
        targetId,
        reason,
        details,
      });
      notifications.show({
        title: 'Zgłoszenie wysłane',
        message: 'Dziękujemy za pomoc w dbaniu o bezpieczeństwo społeczności.',
        color: 'teal',
      });
      setDetails('');
      onClose();
    } catch (err) {
      notifications.show({
        title: 'Nie udało się wysłać zgłoszenia',
        message: err instanceof Error ? err.message : 'Spróbuj ponownie.',
        color: 'red',
      });
    }
  };

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={targetLabel ? `Zgłoś: ${targetLabel}` : 'Zgłoś naruszenie'}
      centered
    >
      <Stack gap="md">
        <Select
          label="Powód zgłoszenia"
          data={REPORT_REASON_OPTIONS}
          value={reason}
          onChange={(v) => setReason((v as ReportReason) || 'OTHER')}
          allowDeselect={false}
        />

        <Textarea
          label="Dodatkowe informacje (opcjonalnie)"
          placeholder="Opisz krótko, co jest nie tak..."
          minRows={3}
          maxLength={500}
          value={details}
          onChange={(e) => setDetails(e.currentTarget.value)}
        />

        <Group justify="flex-end">
          <Button variant="subtle" color="gray" onClick={onClose}>
            Anuluj
          </Button>
          <Button
            color="red"
            leftSection={<IconFlag size={15} />}
            loading={createReport.isPending}
            onClick={() => void handleSubmit()}
          >
            Wyślij zgłoszenie
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
};
