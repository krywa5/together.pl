import type React from 'react';
import { useEffect, useState } from 'react';
import {
  Alert,
  Badge,
  Button,
  Card,
  Group,
  Stack,
  Text,
  Title,
} from '@mantine/core';
import {
  IconBellOff,
  IconBellRinging,
  IconDeviceMobile,
  IconInfoCircle,
  IconSend,
} from '@tabler/icons-react';
import { notifications } from '@mantine/notifications';
import {
  usePushConfig,
  useSendTestPush,
  useSubscribePush,
  useUnsubscribePush,
} from '../../api/hooks';
import {
  getCurrentPushSubscription,
  isIosDevice,
  isStandalonePwa,
  isWebPushSupported,
  subscribeBrowserToWebPush,
  unsubscribeBrowserFromWebPush,
} from '../../lib/pwa';

export const PushNotificationsCard: React.FC = () => {
  const { data: config, isLoading } = usePushConfig();
  const subscribeMutation = useSubscribePush();
  const unsubscribeMutation = useUnsubscribePush();
  const testPushMutation = useSendTestPush();

  const [browserSubscribed, setBrowserSubscribed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [permission, setPermission] = useState<NotificationPermission>(() =>
    typeof Notification !== 'undefined' ? Notification.permission : 'default',
  );

  const supported = isWebPushSupported();
  const iosNeedsHomeScreen = isIosDevice() && !isStandalonePwa();

  useEffect(() => {
    if (!supported) return;
    let active = true;
    void getCurrentPushSubscription()
      .then((sub) => {
        if (active) {
          setBrowserSubscribed(Boolean(sub));
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [supported]);

  const handleEnable = async () => {
    if (!config?.publicKey) return;
    setBusy(true);
    try {
      const sub = await subscribeBrowserToWebPush(config.publicKey);
      await subscribeMutation.mutateAsync(sub);
      setBrowserSubscribed(true);
      setPermission(Notification.permission);
      notifications.show({
        title: 'Powiadomienia Push włączone!',
        message: 'Będziesz otrzymywać powiadomienia na tym urządzeniu o spotkaniach, czacie i przypomnieniach.',
        color: 'teal',
      });
    } catch (err) {
      setPermission(typeof Notification !== 'undefined' ? Notification.permission : 'default');
      notifications.show({
        title: 'Nie udało się włączyć Push',
        message: err instanceof Error ? err.message : 'Spróbuj ponownie.',
        color: 'red',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleDisable = async () => {
    setBusy(true);
    try {
      const endpoint = await unsubscribeBrowserFromWebPush();
      if (endpoint) {
        await unsubscribeMutation.mutateAsync({ endpoint });
      }
      setBrowserSubscribed(false);
      notifications.show({
        title: 'Wyłączono powiadomienia Push',
        message: 'To urządzenie nie będzie już otrzymywać powiadomień Push.',
        color: 'gray',
      });
    } catch (err) {
      notifications.show({
        title: 'Błąd',
        message: err instanceof Error ? err.message : 'Nie udało się wyłączyć powiadomień.',
        color: 'red',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleTest = async () => {
    try {
      const res = await testPushMutation.mutateAsync();
      if (res.delivered > 0) {
        notifications.show({
          title: 'Wysłano testowe powiadomienie',
          message: `Powiadomienie zostało wysłane na ${res.delivered} ${res.delivered === 1 ? 'urządzenie' : 'urządzenia'}.`,
          color: 'teal',
        });
      } else {
        if (res.removed > 0) {
          setBrowserSubscribed(false);
        }
        notifications.show({
          title: 'Nie udało się dostarczyć powiadomienia',
          message:
            res.errors?.[0] ??
            'Brak aktywnej subskrypcji na serwerze. Spróbuj wyłączyć i ponownie włączyć Push.',
          color: 'yellow',
        });
      }
    } catch (err) {
      notifications.show({
        title: 'Nie udało się wysłać testu',
        message: err instanceof Error ? err.message : 'Spróbuj ponownie.',
        color: 'red',
      });
    }
  };

  const isWorking =
    busy || subscribeMutation.isPending || unsubscribeMutation.isPending || isLoading;

  const isActiveOnDevice = browserSubscribed && (config?.subscriptionCount ?? 0) > 0;

  return (
    <Card p={{ base: 'md', sm: 'xl' }} shadow="sm" withBorder>
      <Stack gap="md">
        <Group justify="space-between" align="flex-start" wrap="wrap" gap="xs">
          <div>
            <Group gap="xs" wrap="wrap">
              <Title order={3}>Powiadomienia Push na telefonie</Title>
              {isActiveOnDevice ? (
                <Badge color="teal" variant="light" leftSection={<IconBellRinging size={12} />}>
                  Aktywne na tym urządzeniu
                </Badge>
              ) : (
                <Badge color="gray" variant="light">
                  Wyłączone
                </Badge>
              )}
            </Group>
            <Text size="sm" c="dimmed" mt={4}>
              Otrzymuj natychmiastowe powiadomienia na ekranie blokady o nowych spotkaniach w Twoim
              promieniu, wiadomościach na czacie, komentarzach i przypomnieniach 1h przed startem.
            </Text>
          </div>

          {config && config.subscriptionCount > 0 && (
            <Badge variant="outline" color="teal" leftSection={<IconDeviceMobile size={12} />}>
              Aktywne urządzenia: {config.subscriptionCount}
            </Badge>
          )}
        </Group>

        {iosNeedsHomeScreen ? (
          <Alert color="blue" variant="light" icon={<IconDeviceMobile size={18} />}>
            Na iPhone i iPadzie powiadomienia Push działają po dodaniu aplikacji do ekranu
            początkowego. Stuknij w Safari <strong>Udostępnij → Do ekranu początkowego</strong>,
            otwórz <strong>together.pl</strong> z pulpitu i wróć tutaj, aby włączyć Push.
          </Alert>
        ) : !supported ? (
          <Alert color="gray" variant="light" icon={<IconInfoCircle size={18} />}>
            Ta przeglądarka nie obsługuje powiadomień Web Push. Otwórz together.pl w Chrome, Edge,
            Firefox lub zainstalowanym Safari PWA (iOS 16.4+).
          </Alert>
        ) : config && !config.enabled ? (
          <Alert color="yellow" variant="light" icon={<IconInfoCircle size={18} />}>
            Powiadomienia Push wymagają jeszcze skonfigurowania kluczy VAPID po stronie serwera
            (<code>VAPID_PUBLIC_KEY</code> i <code>VAPID_PRIVATE_KEY</code>).
          </Alert>
        ) : permission === 'denied' ? (
          <Alert color="red" variant="light" icon={<IconBellOff size={18} />}>
            Powiadomienia dla together.pl zostały zablokowane w ustawieniach przeglądarki lub
            systemu. Odblokuj je w ustawieniach witryny i odśwież stronę.
          </Alert>
        ) : (
          <Group gap="xs" wrap="wrap">
            {isActiveOnDevice ? (
              <>
                <Button
                  variant="light"
                  color="teal"
                  leftSection={<IconSend size={16} />}
                  loading={testPushMutation.isPending}
                  onClick={() => void handleTest()}
                >
                  Wyślij testowe powiadomienie
                </Button>
                <Button
                  variant="subtle"
                  color="red"
                  leftSection={<IconBellOff size={16} />}
                  loading={isWorking}
                  onClick={() => void handleDisable()}
                >
                  Wyłącz na tym urządzeniu
                </Button>
              </>
            ) : (
              <Button
                color="teal"
                leftSection={<IconBellRinging size={16} />}
                loading={isWorking}
                disabled={!config?.enabled}
                onClick={() => void handleEnable()}
              >
                Włącz powiadomienia Push na tym urządzeniu
              </Button>
            )}
          </Group>
        )}
      </Stack>
    </Card>
  );
};
