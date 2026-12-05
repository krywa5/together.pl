import { describe, it, expect } from 'vitest';
import { clusterGeoItems } from './cluster';

describe('lib/cluster', () => {
  it('merges nearby markers into a single cluster and keeps distant markers separate', () => {
    const items = [
      { id: 'a', lat: 52.23, lng: 21.01 },
      { id: 'b', lat: 52.231, lng: 21.011 },
      { id: 'c', lat: 50.06, lng: 19.94 },
    ];

    // Simple linear projection (~1000 px per degree)
    const clusters = clusterGeoItems(
      items,
      (lat, lng) => ({ x: lng * 1000, y: lat * 1000 }),
      48,
    );

    expect(clusters).toHaveLength(2);
    expect(clusters[0]?.items.map((i) => i.id)).toEqual(['a', 'b']);
    expect(clusters[0]?.lat).toBeCloseTo(52.2305, 4);
    expect(clusters[1]?.items.map((i) => i.id)).toEqual(['c']);
  });

  it('returns individual markers when zoomed in far enough that pixel distance exceeds threshold', () => {
    const items = [
      { id: 'a', lat: 52.23, lng: 21.01 },
      { id: 'b', lat: 52.235, lng: 21.015 },
    ];

    // High zoom (~20000 px per degree => ~141 px apart > 48 px)
    const clusters = clusterGeoItems(
      items,
      (lat, lng) => ({ x: lng * 20000, y: lat * 20000 }),
      48,
    );

    expect(clusters).toHaveLength(2);
    expect(clusters.every((c) => c.items.length === 1)).toBe(true);
  });
});
