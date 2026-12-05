import type React from 'react';
import {
  Anchor,
  Button,
  Card,
  Container,
  Divider,
  Group,
  List,
  Stack,
  Text,
  Title,
} from '@mantine/core';
import { IconArrowLeft, IconShieldCheck } from '@tabler/icons-react';
import { Link } from '@tanstack/react-router';

export const PrivacyPolicyPage: React.FC = () => {
  const year = new Date().getFullYear();

  return (
    <Container size="md" py={{ base: 'xs', sm: 'sm' }} px={{ base: 0, sm: 'md' }}>
      <Stack gap="md">
        <Group>
          <Button
            component={Link}
            to="/"
            variant="subtle"
            color="gray"
            leftSection={<IconArrowLeft size={16} />}
          >
            Wróć do aplikacji
          </Button>
        </Group>

        <Card p={{ base: 'md', sm: 'xl' }} shadow="sm">
          <Stack gap="lg">
            <Group gap="xs" align="center">
              <IconShieldCheck size={28} color="var(--mantine-color-teal-6)" />
              <div>
                <Title order={2}>Polityka prywatności — together.pl</Title>
                <Text size="xs" c="dimmed">
                  Ostatnia aktualizacja: {year} r. · Adres aplikacji: https://together-pl.krywa5.workers.dev/
                </Text>
              </div>
            </Group>

            <Text size="sm">
              Niniejsza Polityka prywatności wyjaśnia, jakie dane osobowe przetwarzamy w aplikacji
              społecznościowej <strong>together.pl</strong>, w jakim celu je wykorzystujemy oraz
              jakie prawa przysługują użytkownikom.
            </Text>

            <Divider />

            <Stack gap="xs">
              <Title order={4}>1. Administrator danych</Title>
              <Text size="sm">
                Administratorem aplikacji <strong>together.pl</strong> jest Krystian Wasilewski.
                Aplikacja jest bezpłatnym serwisem społecznościowym służącym do organizowania i
                odkrywania lokalnych spotkań w świecie rzeczywistym.
              </Text>
            </Stack>

            <Stack gap="xs">
              <Title order={4}>2. Jakie dane zbieramy i przetwarzamy</Title>
              <List size="sm" spacing="xs">
                <List.Item>
                  <strong>Dane konta:</strong> adres e-mail (używany do logowania i powiadomień,
                  niewidoczny publicznie dla innych użytkowników), imię, nazwisko, opcjonalny
                  pseudonim, wybrany sposób wyświetlania nazwy oraz bezpieczny skrót hasła
                  (PBKDF2-SHA256) lub identyfikator konta Google w przypadku logowania przez Google
                  OAuth.
                </List.Item>
                <List.Item>
                  <strong>Dane publicznego profilu (dobrowolne):</strong> awatar, krótki opis „O
                  mnie”, lista zainteresowań, wiek oraz statystyki aktywności (liczba
                  zorganizowanych i odwiedzonych spotkań, liczba poleceń od uczestników oraz
                  odznaki).
                </List.Item>
                <List.Item>
                  <strong>Dane lokalizacyjne i preferencje powiadomień:</strong> dobrowolnie
                  wskazana przez użytkownika lokalizacja bazowa (współrzędne i nazwa okolicy),
                  promień powiadomień (0–100 km) oraz wybrane kategorie spotkań i ustawienia
                  powiadomień e-mail.
                </List.Item>
                <List.Item>
                  <strong>Treści i aktywność w serwisie:</strong> tworzone spotkania (tytuł, opis,
                  kategoria, czas, lokalizacja spotkania na mapie, limit miejsc, sugerowany
                  przedział wiekowy), deklaracje udziału, statusy dotarcia, wpisy na liście
                  rezerwowej, komentarze publiczne, wiadomości w prywatnym czacie uczestników,
                  polecenia po spotkaniu oraz zgłoszenia naruszeń i lista zablokowanych użytkowników.
                </List.Item>
              </List>
            </Stack>

            <Stack gap="xs">
              <Title order={4}>3. Logowanie przez Google (Google OAuth 2.0)</Title>
              <Text size="sm">
                Jeśli wybierzesz opcję <em>„Kontynuuj z Google”</em>, aplikacja pobiera z Google
                wyłącznie podstawowe dane w ramach standardowych zakresów{' '}
                <code>openid</code>, <code>email</code> oraz <code>profile</code> (adres e-mail,
                imię, nazwisko i unikalny identyfikator konta Google). Dane te służą wyłącznie do
                utworzenia konta lub zalogowania do istniejącego konta o tym samym adresie e-mail.
                Nie uzyskujemy dostępu do Twoich wiadomości, kontaktów, dysku ani kalendarza Google
                i nie przekazujemy danych uzyskanych z Google podmiotom trzecim w celach
                marketingowych ani reklamowych.
              </Text>
            </Stack>

            <Stack gap="xs">
              <Title order={4}>4. Cele przetwarzania danych</Title>
              <List size="sm" spacing="xs">
                <List.Item>
                  Świadczenie podstawowych funkcji aplikacji: wyświetlanie spotkań w okolicy,
                  umożliwienie ich tworzenia, edycji, dołączania, komentowania i korzystania z
                  czatu uczestników.
                </List.Item>
                <List.Item>
                  Wysyłanie powiadomień e-mail zgodnych z ustawieniami użytkownika: powiadomienia o
                  nowych spotkaniach w wybranym promieniu, informacje o dołączeniu lub rezygnacji
                  uczestnika, aktualizacjach spotkania, nowych komentarzach, zwolnieniu miejsca z
                  listy rezerwowej, przypomnieniu ok. 1 godzinę przed spotkaniem oraz wiadomości
                  techniczne (weryfikacja e-mail, reset hasła).
                </List.Item>
                <List.Item>
                  Zapewnienie bezpieczeństwa społeczności poprzez obsługę dwukierunkowego blokowania
                  użytkowników oraz zgłoszeń naruszeń.
                </List.Item>
              </List>
            </Stack>

            <Stack gap="xs">
              <Title order={4}>5. Pliki cookies i sesja</Title>
              <Text size="sm">
                Aplikacja wykorzystuje wyłącznie niezbędne techniczne pliki cookies:
              </Text>
              <List size="sm" spacing="xs">
                <List.Item>
                  <code>together_session</code> (<code>HttpOnly</code>, <code>SameSite=Lax</code>)
                  — utrzymanie zalogowanej sesji użytkownika (token JWT).
                </List.Item>
                <List.Item>
                  <code>together_oauth_state</code> (tymczasowe, ważne do 10 minut) — ochrona przed
                  atakami CSRF podczas logowania przez Google OAuth.
                </List.Item>
              </List>
              <Text size="sm">
                Nie stosujemy plików cookies reklamowych, profilujących ani zewnętrznych skryptów
                śledzących.
              </Text>
            </Stack>

            <Stack gap="xs">
              <Title order={4}>6. Infrastruktura i dostawcy usług</Title>
              <Text size="sm">
                Aplikacja oraz baza danych działają w infrastrukturze <strong>Cloudflare</strong>{' '}
                (Cloudflare Workers i Cloudflare D1). Mapy są ładowane z publicznych zasobów{' '}
                <strong>OpenStreetMap</strong>. Wiadomości e-mail z powiadomieniami mogą być
                dostarczane za pośrednictwem usługi pocztowej (SMTP), a logowanie społecznościowe
                obsługiwane jest przez <strong>Google LLC</strong> (OAuth 2.0).
              </Text>
            </Stack>

            <Stack gap="xs">
              <Title order={4}>7. Prawa użytkownika i okres przechowywania</Title>
              <Text size="sm">
                Dane przechowujemy przez okres posiadania konta w serwisie. W każdej chwili możesz
                samodzielnie zaktualizować swoje dane profilu w{' '}
                <Anchor component={Link} to="/profile" c="teal.6">
                  Ustawieniach użytkownika
                </Anchor>{' '}
                oraz wyłączyć powiadomienia e-mail lub usunąć lokalizację bazową w{' '}
                <Anchor component={Link} to="/settings" c="teal.6">
                  Ustawieniach powiadomień
                </Anchor>
                . Przysługuje Ci również prawo żądania dostępu do danych, ich sprostowania,
                ograniczenia przetwarzania oraz usunięcia konta.
              </Text>
            </Stack>

            <Divider />

            <Group justify="space-between" wrap="wrap">
              <Text size="xs" c="dimmed">
                Zobacz również:{' '}
                <Anchor component={Link} to="/terms" size="xs" c="teal.6">
                  Warunki korzystania z aplikacji (Regulamin)
                </Anchor>
              </Text>
              <Text size="xs" c="dimmed">
                © by Krystian Wasilewski {year}
              </Text>
            </Group>
          </Stack>
        </Card>
      </Stack>
    </Container>
  );
};
