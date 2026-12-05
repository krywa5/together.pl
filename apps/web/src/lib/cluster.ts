export interface GeoItem {
  lat: number;
  lng: number;
}

export interface PointCluster<T extends GeoItem> {
  id: string;
  lat: number;
  lng: number;
  items: T[];
}

export interface ScreenPoint {
  x: number;
  y: number;
}

/**
 * Groups geo items whose projected screen coordinates fall within `radiusPx`
 * of an existing cluster's centroid. Pure & deterministic so it can be unit-tested
 * without a live Leaflet DOM.
 */
export const clusterGeoItems = <T extends GeoItem & { id: string }>(
  items: readonly T[],
  project: (lat: number, lng: number) => ScreenPoint,
  radiusPx = 48,
): PointCluster<T>[] => {
  const radiusSq = radiusPx * radiusPx;
  const internal: Array<{
    sumLat: number;
    sumLng: number;
    cx: number;
    cy: number;
    items: T[];
  }> = [];

  for (const item of items) {
    const pt = project(item.lat, item.lng);
    let target: (typeof internal)[number] | null = null;

    for (const cluster of internal) {
      const dx = cluster.cx - pt.x;
      const dy = cluster.cy - pt.y;
      if (dx * dx + dy * dy <= radiusSq) {
        target = cluster;
        break;
      }
    }

    if (target) {
      const n = target.items.length;
      target.items.push(item);
      target.sumLat += item.lat;
      target.sumLng += item.lng;
      target.cx = (target.cx * n + pt.x) / (n + 1);
      target.cy = (target.cy * n + pt.y) / (n + 1);
    } else {
      internal.push({
        sumLat: item.lat,
        sumLng: item.lng,
        cx: pt.x,
        cy: pt.y,
        items: [item],
      });
    }
  }

  return internal.map((c) => ({
    id: c.items.map((i) => i.id).join(':'),
    lat: c.sumLat / c.items.length,
    lng: c.sumLng / c.items.length,
    items: c.items,
  }));
};
