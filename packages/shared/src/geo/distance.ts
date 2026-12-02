import { ZERO_RADIUS_IMMEDIATE_KM } from '../schemas/settings.js';

export interface Coordinates {
  lat: number;
  lng: number;
}

export interface BoundingBox {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

const EARTH_RADIUS_KM = 6371.0088;

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/**
 * Computes great-circle distance in kilometers between two WGS84 coordinates using Haversine.
 */
export function haversineDistanceKm(a: Coordinates, b: Coordinates): number {
  const dLat = toRadians(b.lat - a.lat);
  const dLng = toRadians(b.lng - a.lng);
  const lat1 = toRadians(a.lat);
  const lat2 = toRadians(b.lat);

  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);

  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));
  return EARTH_RADIUS_KM * c;
}

/**
 * Returns the effective matching radius in km.
 * - Any positive radius R matches distances in [0, R] (including 1 meter away).
 * - Radius 0 km matches immediate vicinity [0, 0.5 km] so nearby neighbors still get notified.
 */
export function getEffectiveRadiusKm(radiusKm: number): number {
  if (radiusKm <= 0) {
    return ZERO_RADIUS_IMMEDIATE_KM;
  }
  return radiusKm;
}

/**
 * Checks whether point B is within the user's notification radius from point A.
 */
export function isWithinRadiusKm(a: Coordinates, b: Coordinates, radiusKm: number): boolean {
  const distance = haversineDistanceKm(a, b);
  return distance <= getEffectiveRadiusKm(radiusKm);
}

/**
 * Computes a latitude/longitude bounding box around a coordinate for fast indexed SQL filtering.
 */
export function getBoundingBox(center: Coordinates, radiusKm: number): BoundingBox {
  const effectiveRadius = getEffectiveRadiusKm(radiusKm);
  const latDelta = (effectiveRadius / EARTH_RADIUS_KM) * (180 / Math.PI);
  const cosLat = Math.cos(toRadians(center.lat));
  const lngDelta =
    Math.abs(cosLat) < 1e-6 ? 180 : latDelta / Math.abs(cosLat);

  return {
    minLat: Math.max(-90, center.lat - latDelta),
    maxLat: Math.min(90, center.lat + latDelta),
    minLng: Math.max(-180, center.lng - lngDelta),
    maxLng: Math.min(180, center.lng + lngDelta),
  };
}

/**
 * Formats a distance in km for user-friendly Polish display.
 */
export function formatDistanceKm(distanceKm: number): string {
  if (distanceKm < 0.05) {
    return '< 50 m';
  }
  if (distanceKm < 1) {
    const meters = Math.round(distanceKm * 1000);
    return `${meters} m`;
  }
  if (distanceKm < 10) {
    return `${distanceKm.toFixed(1).replace('.', ',')} km`;
  }
  return `${Math.round(distanceKm)} km`;
}
