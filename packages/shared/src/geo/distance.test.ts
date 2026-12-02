import { describe, it, expect } from 'vitest';
import {
  formatDistanceKm,
  getBoundingBox,
  getEffectiveRadiusKm,
  haversineDistanceKm,
  isWithinRadiusKm,
} from './distance.js';

describe('geo/distance', () => {
  const warsawCenter = { lat: 52.2297, lng: 21.0122 };
  const oneMeterNorth = { lat: 52.229709, lng: 21.0122 };
  const lazienkiPark = { lat: 52.2151, lng: 21.0352 }; // ~2.26 km from Warsaw center
  const lodzCenter = { lat: 51.7592, lng: 19.456 }; // ~119 km from Warsaw center

  it('returns 0 km for identical coordinates', () => {
    expect(haversineDistanceKm(warsawCenter, warsawCenter)).toBeCloseTo(0, 6);
  });

  it('calculates ~1 meter accurately and includes it in 0 km and 100 km radius', () => {
    const dist = haversineDistanceKm(warsawCenter, oneMeterNorth);
    expect(dist).toBeGreaterThan(0.0005);
    expect(dist).toBeLessThan(0.002);
    expect(isWithinRadiusKm(warsawCenter, oneMeterNorth, 0)).toBe(true);
    expect(isWithinRadiusKm(warsawCenter, oneMeterNorth, 1)).toBe(true);
    expect(isWithinRadiusKm(warsawCenter, oneMeterNorth, 100)).toBe(true);
  });

  it('calculates Warsaw center to Lazienki Park (~2.26 km)', () => {
    const dist = haversineDistanceKm(warsawCenter, lazienkiPark);
    expect(dist).toBeGreaterThan(2.0);
    expect(dist).toBeLessThan(2.5);
    expect(isWithinRadiusKm(warsawCenter, lazienkiPark, 2)).toBe(false);
    expect(isWithinRadiusKm(warsawCenter, lazienkiPark, 3)).toBe(true);
  });

  it('excludes cities outside 100 km radius', () => {
    const dist = haversineDistanceKm(warsawCenter, lodzCenter);
    expect(dist).toBeGreaterThan(110);
    expect(isWithinRadiusKm(warsawCenter, lodzCenter, 100)).toBe(false);
  });

  it('treats 0 km slider value as 0.5 km immediate neighborhood', () => {
    expect(getEffectiveRadiusKm(0)).toBe(0.5);
    expect(getEffectiveRadiusKm(15)).toBe(15);
  });

  it('computes bounding box enclosing points within radius', () => {
    const box = getBoundingBox(warsawCenter, 5);
    expect(lazienkiPark.lat).toBeGreaterThanOrEqual(box.minLat);
    expect(lazienkiPark.lat).toBeLessThanOrEqual(box.maxLat);
    expect(lazienkiPark.lng).toBeGreaterThanOrEqual(box.minLng);
    expect(lazienkiPark.lng).toBeLessThanOrEqual(box.maxLng);
    expect(lodzCenter.lat).toBeLessThan(box.minLat);
  });

  it('formats Polish distances cleanly', () => {
    expect(formatDistanceKm(0.001)).toBe('< 50 m');
    expect(formatDistanceKm(0.35)).toBe('350 m');
    expect(formatDistanceKm(2.26)).toBe('2,3 km');
    expect(formatDistanceKm(24.7)).toBe('25 km');
  });
});
