'use strict'

const { buildGeofenceSettings } = require('../../src/utils/geofence-builder')

const geofenceOf = (settings) => JSON.parse(settings.geofence)

describe('buildGeofenceSettings', () => {
  // Great-circle distance in metres, independent of how the builder computes the circle
  function distance (a, b) {
    const rad = (deg) => deg * Math.PI / 180
    const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
      Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2
    return 2 * 6371000 * Math.asin(Math.sqrt(h))
  }

  it.each([0, 60])('should build a closed 16-point circle around a point at latitude %i', (lat) => {
    const centre = { lat, lng: 5.64 }
    const settings = buildGeofenceSettings({ ...centre, radius: 1000 })
    const geofence = geofenceOf(settings)

    expect(settings.geofenceEnabled).toBe(true)
    expect(geofence).toMatchObject({ id: 'geofence', type: 'polygon' })
    expect(geofence.coords).toHaveLength(17)
    expect(geofence.coords[16]).toEqual(geofence.coords[0])
    expect(Object.keys(geofence.coords[0])).toEqual(['lng', 'lat'])
    // Due north, east, south and west, so it goes all the way round
    expect(geofence.coords[0].lat).toBeGreaterThan(lat)
    expect(geofence.coords[4].lng).toBeGreaterThan(centre.lng)
    expect(geofence.coords[8].lat).toBeLessThan(lat)
    expect(geofence.coords[12].lng).toBeLessThan(centre.lng)
    for (const point of geofence.coords) {
      expect(distance(centre, point)).toBeCloseTo(1000, -1)
    }
  })

  const triangle = [{ lat: 1, lng: 2 }, { lat: 3, lng: 4 }, { lat: 5, lng: 6 }]
  const closedTriangle = [{ lng: 2, lat: 1 }, { lng: 4, lat: 3 }, { lng: 6, lat: 5 }, { lng: 2, lat: 1 }]

  it.each([
    ['closes an open polygon', triangle],
    ['keeps a closed polygon', [...triangle, { lat: 1, lng: 2 }]]
  ])('should build a polygon that %s', (_, coords) => {
    expect(buildGeofenceSettings({ coords })).toEqual({
      geofenceEnabled: true,
      geofence: JSON.stringify({ id: 'geofence', type: 'polygon', coords: closedTriangle })
    })
  })

  it.each([false, true])('should only switch the geofence for { enabled: %s }', (enabled) => {
    expect(buildGeofenceSettings({ enabled })).toEqual({ geofenceEnabled: enabled })
  })

  it.each([
    { coords: triangle, enabled: false },
    { lat: 0, lng: 0, radius: 10, enabled: false }
  ])('should store the shape switched off for %j', (payload) => {
    const settings = buildGeofenceSettings(payload)
    expect(settings.geofenceEnabled).toBe(false)
    expect(geofenceOf(settings).coords.length).toBeGreaterThan(3)
  })

  it.each([
    [null, 'msg.payload must be an object'],
    [1796842800000, 'msg.payload must be an object'],
    ['trigger', 'msg.payload must be an object'],
    [[], 'msg.payload must be an object'],
    [{}, 'msg.payload needs lat/lng/radius, coords or enabled'],
    [{ enabled: 'false' }, '"enabled" must be true or false'],
    [{ lat: 91, lng: 0, radius: 10 }, '"lat" must be a number from -90 to 90, got 91'],
    [{ lat: -91, lng: 0, radius: 10 }, '"lat" must be a number from -90 to 90, got -91'],
    [{ lat: '53', lng: 0, radius: 10 }, '"lat" must be a number from -90 to 90, got 53'],
    [{ lat: 0, lng: -181, radius: 10 }, '"lng" must be a number from -180 to 180, got -181'],
    [{ lat: 0, radius: 10 }, '"lng" must be a number from -180 to 180, got undefined'],
    [{ lat: 0, lng: 0 }, '"radius" must be a number of metres above 0, got undefined'],
    [{ lat: 0, lng: 0, radius: 0 }, '"radius" must be a number of metres above 0, got 0'],
    [{ lat: 0, lng: 179.999, radius: 1000 }, 'The circle crosses the 180° meridian or a pole'],
    [{ lat: 89.999, lng: 0, radius: 1000 }, 'The circle crosses the 180° meridian or a pole'],
    [{ coords: triangle.slice(0, 2) }, '"coords" must be an array of at least 3 points'],
    [{ coords: 'none' }, '"coords" must be an array of at least 3 points'],
    [{ coords: [] }, '"coords" must be an array of at least 3 points'],
    [{ coords: [...triangle.slice(0, 2), triangle[0]] }, '"coords" must be an array of at least 3 points'],
    [{ coords: [...triangle, null] }, '"lat" must be a number from -90 to 90, got undefined'],
    [{ coords: [...triangle, { lat: 0, lng: 200 }] }, '"lng" must be a number from -180 to 180, got 200']
  ])('should reject %j', (payload, message) => {
    expect(() => buildGeofenceSettings(payload)).toThrow(message)
  })
})
