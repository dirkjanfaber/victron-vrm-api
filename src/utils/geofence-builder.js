'use strict'

const EARTH_RADIUS = 6371000 // metres
const CIRCLE_POINTS = 16

/**
 * Build the body for POST /installations/{id}/settings
 *
 * Accepts msg.payload as:
 *   { lat, lng, radius, enabled? } - a 16-point polygon around the point, radius in metres
 *   { coords: [{ lat, lng }, ...], enabled? } - that polygon, closed if the last point differs from the first
 *   { enabled } - only switch the geofence on or off, keeping the stored polygon
 *
 * VRM wants the geofence as a JSON string, although its spec says object.
 */
function buildGeofenceSettings (payload) {
  if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) {
    throw new Error('msg.payload must be an object')
  }
  const { lat, lng, radius, coords, enabled } = payload
  if (enabled !== undefined && typeof enabled !== 'boolean') {
    throw new Error('"enabled" must be true or false')
  }

  let polygon
  if (coords !== undefined) {
    polygon = closedPolygon(coords)
  } else if (lat !== undefined || lng !== undefined || radius !== undefined) {
    polygon = circle(lat, lng, radius)
  } else if (enabled !== undefined) {
    return { geofenceEnabled: enabled }
  } else {
    throw new Error('msg.payload needs lat/lng/radius, coords or enabled')
  }

  return {
    geofenceEnabled: enabled ?? true,
    geofence: JSON.stringify({ id: 'geofence', type: 'polygon', coords: polygon })
  }
}

function validatePoint (lat, lng) {
  if (!Number.isFinite(lat) || Math.abs(lat) > 90) {
    throw new Error(`"lat" must be a number from -90 to 90, got ${lat}`)
  }
  if (!Number.isFinite(lng) || Math.abs(lng) > 180) {
    throw new Error(`"lng" must be a number from -180 to 180, got ${lng}`)
  }
}

function closedPolygon (coords) {
  if (!Array.isArray(coords) || coords.length < 3) {
    throw new Error('"coords" must be an array of at least 3 points')
  }
  const polygon = coords.map(point => {
    validatePoint(point?.lat, point?.lng)
    // Only lng and lat, in the order VRM stores them; drops e.g. an altitude
    return { lng: point.lng, lat: point.lat }
  })
  const first = polygon[0]
  const last = polygon[polygon.length - 1]
  if (first.lat !== last.lat || first.lng !== last.lng) polygon.push(first)
  // A closed list such as [A, B, A] passes the length check above
  if (polygon.length < 4) {
    throw new Error('"coords" must be an array of at least 3 points')
  }
  return polygon
}

function circle (lat, lng, radius) {
  validatePoint(lat, lng)
  if (!Number.isFinite(radius) || radius <= 0) {
    throw new Error(`"radius" must be a number of metres above 0, got ${radius}`)
  }
  const dLat = radius / EARTH_RADIUS * 180 / Math.PI
  const dLng = dLat / Math.cos(lat * Math.PI / 180)
  const polygon = Array.from({ length: CIRCLE_POINTS }, (_, i) => {
    const angle = 2 * Math.PI * i / CIRCLE_POINTS
    return { lng: lng + dLng * Math.sin(angle), lat: lat + dLat * Math.cos(angle) }
  })
  if (polygon.some(point => Math.abs(point.lat) > 90 || Math.abs(point.lng) > 180)) {
    throw new Error('The circle crosses the 180° meridian or a pole')
  }
  polygon.push(polygon[0])
  return polygon
}

module.exports = { buildGeofenceSettings }
