import type React from 'react';
import { useEffect, useMemo, useState } from 'react';
import { Box, Button, Paper, Stack, Text } from '@mantine/core';
import {
  Circle,
  MapContainer,
  Marker,
  Popup,
  TileLayer,
  useMap,
  useMapEvents,
} from 'react-leaflet';
import L from 'leaflet';
import {
  formatDistanceKm,
  getEffectiveRadiusKm,
  type MeetingSummary,
} from '@together/shared';
import { clusterGeoItems } from '../lib/cluster';

export interface MeetingsMapProps {
  meetings: MeetingSummary[];
  homeLocation?: { lat: number; lng: number; radiusKm: number } | null;
  userGpsLocation?: { lat: number; lng: number } | null;
  flyToTarget?: [number, number] | null;
  selectedMeetingId?: string | null;
  onSelectMeeting?: (meeting: MeetingSummary) => void;
  height?: string | number;
}

const POLAND_CENTER: [number, number] = [52.0693, 19.4803];

const pinIcon = (variant: 'now' | 'scheduled' | 'home') => {
  return L.divIcon({
    className: '',
    html: `<div class="together-pin together-pin--${variant}"><div class="together-pin__dot"></div></div>`,
    iconSize: [34, 34],
    iconAnchor: [17, 34],
    popupAnchor: [0, -34],
  });
};

const clusterIcon = (count: number, hasLiveNow: boolean) => {
  return L.divIcon({
    className: '',
    html: `<div class="together-cluster${hasLiveNow ? ' together-cluster--has-now' : ''}">${count}</div>`,
    iconSize: [40, 40],
    iconAnchor: [20, 20],
    popupAnchor: [0, -22],
  });
};

const gpsDotIcon = () => {
  return L.divIcon({
    className: '',
    html: '<div class="together-gps-dot"></div>',
    iconSize: [18, 18],
    iconAnchor: [9, 9],
    popupAnchor: [0, -10],
  });
};

const MapFlyController: React.FC<{ target: [number, number] | null }> = ({ target }) => {
  const map = useMap();
  useEffect(() => {
    if (target) {
      map.flyTo(target, Math.max(map.getZoom(), 13), { duration: 0.65 });
    }
  }, [map, target]);
  return null;
};

const ClusteredMarkers: React.FC<{
  meetings: MeetingSummary[];
  onSelectMeeting?: (meeting: MeetingSummary) => void;
}> = ({ meetings, onSelectMeeting }) => {
  const map = useMap();
  const [viewportTick, setViewportTick] = useState(0);

  useMapEvents({
    zoomend: () => setViewportTick((t) => t + 1),
    moveend: () => setViewportTick((t) => t + 1),
  });

  const zoom = map.getZoom();
  const clusters = useMemo(() => {
    void viewportTick;
    if (meetings.length <= 1) {
      return meetings.map((m) => ({
        id: m.id,
        lat: m.lat,
        lng: m.lng,
        items: [m],
      }));
    }
    return clusterGeoItems(
      meetings,
      (lat, lng) => {
        const pt = map.latLngToLayerPoint([lat, lng]);
        return { x: pt.x, y: pt.y };
      },
      zoom >= 16 ? 18 : 48,
    );
  }, [map, meetings, viewportTick, zoom]);

  return (
    <>
      {clusters.map((cluster) => {
        if (cluster.items.length === 1) {
          const meeting = cluster.items[0]!;
          return (
            <Marker
              key={meeting.id}
              position={[meeting.lat, meeting.lng]}
              icon={pinIcon(meeting.mode === 'NOW' ? 'now' : 'scheduled')}
            >
              <Popup>
                <Stack gap={4} miw={180}>
                  <Text fw={700} size="sm">
                    {meeting.title}
                  </Text>
                  <Text size="xs" c="dimmed">
                    {meeting.locationName}
                    {meeting.distanceKm !== null
                      ? ` · ${formatDistanceKm(meeting.distanceKm)}`
                      : ''}
                  </Text>
                  <Button
                    size="xs"
                    variant="light"
                    color="teal"
                    mt={4}
                    onClick={() => onSelectMeeting?.(meeting)}
                  >
                    Otwórz szczegóły
                  </Button>
                </Stack>
              </Popup>
            </Marker>
          );
        }

        const hasLiveNow = cluster.items.some((m) => m.mode === 'NOW' && !m.isArchived);
        return (
          <Marker
            key={`cluster-${cluster.id}`}
            position={[cluster.lat, cluster.lng]}
            icon={clusterIcon(cluster.items.length, hasLiveNow)}
            eventHandlers={{
              click: () => {
                if (zoom < 16) {
                  map.flyTo([cluster.lat, cluster.lng], Math.min(zoom + 2, 16), {
                    duration: 0.45,
                  });
                }
              },
            }}
          >
            {zoom >= 16 && (
              <Popup>
                <Stack gap={6} miw={200}>
                  <Text fw={700} size="xs" c="dimmed">
                    Spotkania w tym miejscu ({cluster.items.length})
                  </Text>
                  {cluster.items.map((m) => (
                    <Button
                      key={m.id}
                      size="xs"
                      variant="light"
                      color={m.mode === 'NOW' ? 'orange' : 'teal'}
                      justify="flex-start"
                      onClick={() => onSelectMeeting?.(m)}
                    >
                      {m.title}
                    </Button>
                  ))}
                </Stack>
              </Popup>
            )}
          </Marker>
        );
      })}
    </>
  );
};

export const MeetingsMap: React.FC<MeetingsMapProps> = ({
  meetings,
  homeLocation,
  userGpsLocation,
  flyToTarget = null,
  onSelectMeeting,
  height = 'calc(100vh - 196px)',
}) => {
  const firstMeeting = meetings[0];
  const center: [number, number] = userGpsLocation
    ? [userGpsLocation.lat, userGpsLocation.lng]
    : homeLocation
      ? [homeLocation.lat, homeLocation.lng]
      : firstMeeting
        ? [firstMeeting.lat, firstMeeting.lng]
        : POLAND_CENTER;

  const zoom = userGpsLocation ? 13 : homeLocation ? 12 : firstMeeting ? 11 : 6;

  return (
    <Paper withBorder radius="lg" style={{ overflow: 'hidden', height }}>
      <Box style={{ height: '100%', width: '100%' }}>
        <MapContainer center={center} zoom={zoom} style={{ height: '100%', width: '100%' }}>
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <MapFlyController target={flyToTarget} />

          {userGpsLocation && (
            <Marker
              position={[userGpsLocation.lat, userGpsLocation.lng]}
              icon={gpsDotIcon()}
            >
              <Popup>
                <Text size="sm" fw={600}>
                  Twoja bieżąca pozycja (GPS)
                </Text>
              </Popup>
            </Marker>
          )}

          {homeLocation && (
            <>
              <Marker
                position={[homeLocation.lat, homeLocation.lng]}
                icon={pinIcon('home')}
              >
                <Popup>
                  <Text size="sm" fw={600}>
                    Twoja lokalizacja bazowa
                  </Text>
                  <Text size="xs" c="dimmed">
                    Promień powiadomień: {homeLocation.radiusKm} km
                  </Text>
                </Popup>
              </Marker>
              <Circle
                center={[homeLocation.lat, homeLocation.lng]}
                radius={getEffectiveRadiusKm(homeLocation.radiusKm) * 1000}
                pathOptions={{
                  color: '#2563eb',
                  fillColor: '#3b82f6',
                  fillOpacity: 0.08,
                  dashArray: '6 6',
                  weight: 1.5,
                }}
              />
            </>
          )}

          <ClusteredMarkers meetings={meetings} onSelectMeeting={onSelectMeeting} />
        </MapContainer>
      </Box>
    </Paper>
  );
};
