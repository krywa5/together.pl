import type React from 'react';
import { useEffect, useState } from 'react';
import { ActionIcon, Box, Group, Paper, Stack, Text, TextInput } from '@mantine/core';
import { IconCurrentLocation, IconSearch } from '@tabler/icons-react';
import { Circle, MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import { getEffectiveRadiusKm } from '@together/shared';

export interface SelectedLocation {
  lat: number;
  lng: number;
  label?: string;
}

export interface LocationPickerMapProps {
  value: SelectedLocation | null;
  onChange: (location: SelectedLocation) => void;
  radiusKm?: number;
  height?: number;
  showSearch?: boolean;
  showGeolocate?: boolean;
  pinVariant?: 'now' | 'scheduled' | 'home';
}

const DEFAULT_CENTER: [number, number] = [52.2297, 21.0122]; // Warszawa

const createPinIcon = (variant: 'now' | 'scheduled' | 'home') => {
  return L.divIcon({
    className: '',
    html: `<div class="together-pin together-pin--${variant}"><div class="together-pin__dot"></div></div>`,
    iconSize: [34, 34],
    iconAnchor: [17, 34],
  });
};

const MapClickHandler: React.FC<{ onPick: (lat: number, lng: number) => void }> = ({ onPick }) => {
  useMapEvents({
    click(e) {
      onPick(e.latlng.lat, e.latlng.lng);
    },
  });
  return null;
};

const MapRecenter: React.FC<{ center: [number, number] | null }> = ({ center }) => {
  const map = useMap();
  useEffect(() => {
    if (center) {
      map.flyTo(center, Math.max(map.getZoom(), 13), { duration: 0.6 });
    }
  }, [center, map]);
  return null;
};

export const LocationPickerMap: React.FC<LocationPickerMapProps> = ({
  value,
  onChange,
  radiusKm,
  height = 320,
  showSearch = true,
  showGeolocate = true,
  pinVariant = 'scheduled',
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [flyTarget, setFlyTarget] = useState<[number, number] | null>(null);

  const handleSearch = async () => {
    const q = searchQuery.trim();
    if (!q) return;
    setSearching(true);
    setSearchError(null);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=pl&q=${encodeURIComponent(q)}`,
        {
          headers: {
            Accept: 'application/json',
          },
        },
      );
      const items = (await res.json()) as Array<{
        lat: string;
        lon: string;
        display_name: string;
      }>;
      const first = items[0];
      if (!first) {
        setSearchError('Nie znaleziono takiego miejsca. Spróbuj innej nazwy lub kliknij na mapie.');
        return;
      }
      const lat = Number(first.lat);
      const lng = Number(first.lon);
      const shortLabel = first.display_name.split(',').slice(0, 2).join(', ');
      onChange({ lat, lng, label: shortLabel });
      setFlyTarget([lat, lng]);
    } catch {
      setSearchError('Nie udało się wyszukać adresu. Kliknij bezpośrednio na mapie.');
    } finally {
      setSearching(false);
    }
  };

  const handleGeolocate = () => {
    if (!navigator.geolocation) {
      setSearchError('Twoja przeglądarka nie obsługuje geolokalizacji.');
      return;
    }
    setSearchError(null);
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        onChange({ lat, lng, label: 'Moja bieżąca lokalizacja' });
        setFlyTarget([lat, lng]);
        setLocating(false);
      },
      (err) => {
        setLocating(false);
        setSearchError(
          err.code === err.PERMISSION_DENIED
            ? 'Brak zgody na dostęp do lokalizacji GPS. Zezwól w ustawieniach przeglądarki lub kliknij na mapie.'
            : 'Nie udało się pobrać bieżącej lokalizacji. Kliknij punkt na mapie.',
        );
      },
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 60_000 },
    );
  };

  const center: [number, number] = value ? [value.lat, value.lng] : DEFAULT_CENTER;

  return (
    <Stack gap="xs">
      {(showSearch || showGeolocate) && (
        <Group gap="xs" align="flex-end">
          {showSearch && (
            <TextInput
              style={{ flex: 1 }}
              placeholder="Wyszukaj park, ulicę lub miasto (np. Park Łazienkowski, Warszawa)"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.currentTarget.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleSearch();
                }
              }}
              rightSection={
                <ActionIcon
                  variant="subtle"
                  color="teal"
                  aria-label="Szukaj miejsca"
                  loading={searching}
                  onClick={() => void handleSearch()}
                >
                  <IconSearch size={16} />
                </ActionIcon>
              }
            />
          )}
          {showGeolocate && (
            <ActionIcon
              size="lg"
              variant="light"
              color="teal"
              title="Użyj mojej bieżącej lokalizacji"
              aria-label="Użyj mojej bieżącej lokalizacji"
              loading={locating}
              onClick={handleGeolocate}
            >
              <IconCurrentLocation size={18} />
            </ActionIcon>
          )}
        </Group>
      )}

      {searchError && (
        <Text size="xs" c="red">
          {searchError}
        </Text>
      )}

      <Paper withBorder radius="md" style={{ overflow: 'hidden' }}>
        <Box h={{ base: Math.min(height, 240), sm: height }}>
          <MapContainer
            center={center}
            zoom={value ? 13 : 6}
            style={{ height: '100%', width: '100%' }}
          >
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            <MapClickHandler
              onPick={(lat, lng) =>
                onChange({
                  lat: Number(lat.toFixed(6)),
                  lng: Number(lng.toFixed(6)),
                  label: value?.label,
                })
              }
            />
            <MapRecenter center={flyTarget} />
            {value && (
              <>
                <Marker position={[value.lat, value.lng]} icon={createPinIcon(pinVariant)} />
                {radiusKm !== undefined && (
                  <Circle
                    center={[value.lat, value.lng]}
                    radius={getEffectiveRadiusKm(radiusKm) * 1000}
                    pathOptions={{
                      color: '#0d9488',
                      fillColor: '#14b8a6',
                      fillOpacity: 0.14,
                      weight: 2,
                    }}
                  />
                )}
              </>
            )}
          </MapContainer>
        </Box>
      </Paper>

      <Text size="xs" c="dimmed">
        {value
          ? `Wybrane współrzędne: ${value.lat.toFixed(5)}, ${value.lng.toFixed(5)} (kliknij na mapie, aby zmienić punkt)`
          : 'Kliknij w dowolnym miejscu na mapie lub użyj wyszukiwarki, aby wskazać lokalizację.'}
      </Text>
    </Stack>
  );
};
