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
import { IconArrowLeft, IconFileDescription } from '@tabler/icons-react';
import { Link } from '@tanstack/react-router';

export const TermsOfServicePage: React.FC = () => {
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
              <IconFileDescription size={28} color="var(--mantine-color-teal-6)" />
              <div>
                <Title order={2}>Warunki korzystania z aplikacji — together.pl</Title>
                <Text size="xs" c="dimmed">
                  Ostatnia aktualizacja: {year} r. · Adres aplikacji: https://together-pl.krywa5.workers.dev/
                </Text>
              </div>
            </Group>

            <Text size="sm">
              Korzystając z aplikacji <strong>together.pl</strong>, akceptujesz poniższe Warunki
              korzystania. Zasady te mają na celu zapewnienie przyjaznej i bezpiecznej przestrzeni
              do organizowania lokalnych spotkań.
            </Text>

            <Divider />

            <Stack gap="xs">
              <Title order={4}>1. Zakres działania aplikacji</Title>
              <Text size="sm">
                <strong>together.pl</strong> jest bezpłatną aplikacją internetową umożliwiającą
                przeglądanie na mapie oraz tworzenie otwartych spotkań w okolicy (np. spacer, kawa,
                sport, gry planszowe, coworking, wyjścia kulturalne), dołączanie do nich,
                komunikację między uczestnikami oraz otrzymywanie powiadomień e-mail.
              </Text>
            </Stack>

            <Stack gap="xs">
              <Title order={4}>2. Konto użytkownika</Title>
              <List size="sm" spacing="xs">
                <List.Item>
                  Przeglądanie publicznej listy spotkań jest dostępne bez logowania. Tworzenie
                  spotkań, zapisy, komentarze, prywatny czat uczestników oraz polecenia wymagają
                  założenia konta (za pomocą adresu e-mail i hasła lub logowania przez Google).
                </List.Item>
                <List.Item>
                  Z aplikacji mogą korzystać osoby, które ukończyły co najmniej 13 lat (osoby
                  niepełnoletnie za zgodą rodzica lub opiekuna prawnego).
                </List.Item>
                <List.Item>
                  Użytkownik zobowiązuje się do podawania prawdziwych danych, zachowania poufności
                  hasła oraz nieudostępniania swojego konta osobom trzecim.
                </List.Item>
              </List>
            </Stack>

            <Stack gap="xs">
              <Title order={4}>3. Zasady społeczności i zakazane zachowania</Title>
              <Text size="sm">Zabronione jest wykorzystywanie aplikacji do:</Text>
              <List size="sm" spacing="xs">
                <List.Item>
                  publikowania spamu, reklam komercyjnych, linków phishingowych lub złośliwego
                  oprogramowania;
                </List.Item>
                <List.Item>
                  nękania, obrażania, dyskryminacji, mowy nienawiści lub naruszania dóbr osobistych
                  innych użytkowników;
                </List.Item>
                <List.Item>
                  podszywania się pod inne osoby lub tworzenia fałszywych spotkań wprowadzających
                  uczestników w błąd;
                </List.Item>
                <List.Item>
                  podejmowania prób obchodzenia zabezpieczeń, automatycznego pobierania danych
                  (scrapingu) lub zakłócania pracy serwisu.
                </List.Item>
              </List>
            </Stack>

            <Stack gap="xs">
              <Title order={4}>4. Bezpieczeństwo podczas spotkań w realu</Title>
              <Text size="sm">
                <strong>together.pl</strong> pełni wyłącznie rolę narzędzia ułatwiającego nawiązanie
                kontaktu. Administrator nie weryfikuje tożsamości użytkowników w świecie
                rzeczywistym ani nie nadzoruje przebiegu spotkań. Udział w każdym spotkaniu jest
                dobrowolny i odbywa się na wyłączną odpowiedzialność jego uczestników. Zalecamy
                organizowanie pierwszych spotkań w dobrze oświetlonych miejscach publicznych oraz
                korzystanie z wbudowanych narzędzi bezpieczeństwa (zgłaszanie nadużyć, blokowanie
                użytkowników, podgląd profilu i poleceń).
              </Text>
            </Stack>

            <Stack gap="xs">
              <Title order={4}>5. Moderacja i narzędzia ochrony</Title>
              <Text size="sm">
                Każdy zalogowany użytkownik może zgłosić naruszenie dotyczące spotkania, komentarza
                lub profilu oraz zablokować wybranego użytkownika (blokada działa dwukierunkowo).
                Administrator zastrzega sobie prawo do usuwania treści oraz blokowania kont
                naruszających niniejsze Warunki.
              </Text>
            </Stack>

            <Stack gap="xs">
              <Title order={4}>6. Dostępność usługi i odpowiedzialność</Title>
              <Text size="sm">
                Aplikacja jest udostępniana bezpłatnie w stanie „tak jak jest” (<em>as-is</em>).
                Dokładamy starań, aby działała stabilnie i bez przerw, jednak nie gwarantujemy
                nieprzerwanej dostępności ani nie ponosimy odpowiedzialności za szkody wynikające z
                czasowych przerw technicznych lub działań innych użytkowników.
              </Text>
            </Stack>

            <Stack gap="xs">
              <Title order={4}>7. Prywatność i zmiany warunków</Title>
              <Text size="sm">
                Zasady przetwarzania danych osobowych opisuje nasza{' '}
                <Anchor component={Link} to="/privacy" c="teal.6">
                  Polityka prywatności
                </Anchor>
                . Administrator może aktualizować niniejsze Warunki w związku z rozwojem aplikacji;
                aktualna wersja jest zawsze dostępna pod adresem <code>/terms</code>.
              </Text>
            </Stack>

            <Divider />

            <Group justify="space-between" wrap="wrap">
              <Text size="xs" c="dimmed">
                Zobacz również:{' '}
                <Anchor component={Link} to="/privacy" size="xs" c="teal.6">
                  Polityka prywatności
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
