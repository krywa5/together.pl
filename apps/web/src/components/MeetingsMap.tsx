import { Box, Button, Paper, Stack, Text } from '@mantine/core';
import { Circle, MapContainer, Marker, Popup, TileLayer } from 'react-leaflet';
import L from 'leaflet';
import {
  formatDistanceKm,
  getEffectiveRadiusKm,
  type MeetingSummary,
} from '@together/shared';

export interface MeetingsMapProps {
  meetings: MeetingSummary[];
  homeLocation?: { lat: number; lng: number; radiusKm: number } | null;
  selectedMeetingId?: string | null;
  onSelectMeeting?: (meeting: MeetingSummary) => void;
  height?: string | number;
}

const POLAND_CENTER: [number, number] = [52.0693, 19.4803];

function pinIcon(variant: 'now' | 'scheduled' | 'home') {
  return L.divIcon({
    className: '',
    html: `<div class="together-pin together-pin--${variant}"><div class="together-pin__dot"></div></div>`,
    iconSize: [34, 34],
    iconAnchor: [17, 34],
    popupAnchor: [0, -34],
  });
}

export function MeetingsMap({
  meetings,
  homeLocation,
  onSelectMeeting,
  height = 'calc(100vh - 196px)',
}: MeetingsMapProps) {
  const firstMeeting = meetings[0];
  const center: [number, number] = homeLocation
    ? [homeLocation.lat, homeLocation.lng]
    : firstMeeting
      ? [firstMeeting.lat, firstMeeting.lng]
      : POLAND_CENTER;

  const zoom = homeLocation ? 12 : firstMeeting ? 11 : 6;

  return (
    <Paper withBorder radius="lg" style={{ overflow: 'hidden', height }}>
      <Box style={{ height: '100%', width: '100%' }}>
        <MapContainer center={center} zoom={zoom} style={{ height: '100%', width: '100%' }}>
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />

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

          {meetings.map((meeting) => (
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
          ))}
        </MapContainer>
      </Box>
    </Paper>
  );
}
