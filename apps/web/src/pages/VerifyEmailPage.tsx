import type React from 'react';
import { useEffect, useRef } from 'react';
import { Alert, Button, Card, Container, Group, Loader, Stack, Text, Title } from '@mantine/core';
import { IconAlertCircle, IconCheck } from '@tabler/icons-react';
import { Link, useSearch } from '@tanstack/react-router';
import { useVerifyEmail } from '../api/hooks';

export const VerifyEmailPage: React.FC = () => {
  const search = useSearch({ from: '/verify-email' });
  const verifyEmail = useVerifyEmail();
  const attemptedRef = useRef(false);

  useEffect(() => {
    if (search.token && !attemptedRef.current) {
      attemptedRef.current = true;
      verifyEmail.mutate(search.token);
    }
  }, [search.token, verifyEmail]);

  return (
    <Container size="xs" py={{ base: 'md', sm: 'xl' }} px={{ base: 0, sm: 'md' }}>
      <Card p={{ base: 'md', sm: 'xl' }} shadow="sm">
        <Stack gap="md">
          <Title order={2}>Weryfikacja adresu e-mail</Title>

          {!search.token ? (
            <Alert color="red" icon={<IconAlertCircle size={18} />} title="Brak tokenu">
              Link weryfikacyjny jest niekompletny.
            </Alert>
          ) : verifyEmail.isPending ? (
            <Group gap="sm">
              <Loader size="sm" color="teal" />
              <Text size="sm">Potwierdzamy Twój adres e-mail...</Text>
            </Group>
          ) : verifyEmail.isSuccess ? (
            <Alert color="teal" icon={<IconCheck size={18} />} title="Adres e-mail zweryfikowany!">
              Dziękujemy — Twoje konto w together.pl ma już potwierdzony adres e-mail.
            </Alert>
          ) : verifyEmail.isError ? (
            <Alert color="red" icon={<IconAlertCircle size={18} />} title="Nie udało się zweryfikować">
              {verifyEmail.error.message}
            </Alert>
          ) : null}

          <Button component={Link} to="/" color="teal">
            Przejdź do spotkań w okolicy
          </Button>
        </Stack>
      </Card>
    </Container>
  );
};
