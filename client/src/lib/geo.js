// Geographic utilities, verified browser GPS acquisition, and free OSM reverse geocoding.

export const OAU_CENTER = { latitude: 7.5180, longitude: 4.5210 }

export const KNOWN_LOCATIONS = [
  // OAU Campus — Halls
  { id: 'awo-hall', name: 'Awo Hall', area: 'OAU Campus', type: 'HALL', zone: 'CAMPUS', latitude: 7.5150, longitude: 4.5162 },
  { id: 'awolowo-hall', name: 'Awolowo Hall', area: 'OAU Campus', type: 'HALL', zone: 'CAMPUS', latitude: 7.5150, longitude: 4.5162 },
  { id: 'moremi-hall', name: 'Moremi Hall', area: 'OAU Campus', type: 'HALL', zone: 'CAMPUS', latitude: 7.5205, longitude: 4.5234 },
  { id: 'fajuyi-hall', name: 'Fajuyi Hall', area: 'OAU Campus', type: 'HALL', zone: 'CAMPUS', latitude: 7.5208, longitude: 4.5210 },
  { id: 'mozambique-hall', name: 'Mozambique Hall', area: 'OAU Campus', type: 'HALL', zone: 'CAMPUS', latitude: 7.5164, longitude: 4.5176 },
  { id: 'angola-hall', name: 'Angola Hall', area: 'OAU Campus', type: 'HALL', zone: 'CAMPUS', latitude: 7.5142, longitude: 4.5152 },
  { id: 'etf-hall', name: 'ETF Hall', area: 'OAU Campus', type: 'HALL', zone: 'CAMPUS', latitude: 7.5168, longitude: 4.5146 },
  { id: 'akintola-hall', name: 'Akintola Hall', area: 'OAU Campus', type: 'HALL', zone: 'CAMPUS', latitude: 7.5193, longitude: 4.5226 },
  { id: 'alumni-hall', name: 'Alumni Hall', area: 'OAU Campus', type: 'HALL', zone: 'CAMPUS', latitude: 7.5215, longitude: 4.5245 },
  { id: 'pg-hall', name: 'PG Hall (Murtala Muhammed)', area: 'OAU Campus', type: 'HALL', zone: 'CAMPUS', latitude: 7.5240, longitude: 4.5255 },

  // OAU Campus — Landmarks & Faculties
  { id: 'sub', name: 'Student Union Building (SUB)', area: 'OAU Campus', type: 'LANDMARK', zone: 'CAMPUS', latitude: 7.5177, longitude: 4.5210 },
  { id: 'bukateria', name: 'New Bukateria / Central Market', area: 'OAU Campus', type: 'LANDMARK', zone: 'CAMPUS', latitude: 7.5186, longitude: 4.5201 },
  { id: 'library', name: 'Hezekiah Oluwasanmi Library', area: 'OAU Campus', type: 'LANDMARK', zone: 'CAMPUS', latitude: 7.5185, longitude: 4.5230 },
  { id: 'tech', name: 'Faculty of Technology', area: 'OAU Campus', type: 'FACULTY', zone: 'CAMPUS', latitude: 7.5212, longitude: 4.5262 },
  { id: 'science', name: 'Faculty of Science', area: 'OAU Campus', type: 'FACULTY', zone: 'CAMPUS', latitude: 7.5190, longitude: 4.5248 },
  { id: 'social-sci', name: 'Faculty of Social Sciences', area: 'OAU Campus', type: 'FACULTY', zone: 'CAMPUS', latitude: 7.5174, longitude: 4.5242 },
  { id: 'main-gate', name: 'Main Gate', area: 'OAU Campus', type: 'GATE', zone: 'CAMPUS', latitude: 7.5194, longitude: 4.5276 },
  { id: 'maintenance', name: 'Road 1 / Maintenance', area: 'OAU Campus', type: 'GATE', zone: 'CAMPUS', latitude: 7.5136, longitude: 4.5295 },

  // Ile-Ife — Off-Campus
  { id: 'mayfair', name: 'Mayfair', area: 'Ile-Ife (Off-campus)', type: 'OFF_CAMPUS', zone: 'NEAR_OFF_CAMPUS', latitude: 7.4980, longitude: 4.5440 },
  { id: 'asherifa', name: 'Asherifa', area: 'Ile-Ife (Off-campus)', type: 'OFF_CAMPUS', zone: 'NEAR_OFF_CAMPUS', latitude: 7.5082, longitude: 4.5086 },
  { id: 'damico', name: 'Damico', area: 'Ile-Ife (Off-campus)', type: 'OFF_CAMPUS', zone: 'NEAR_OFF_CAMPUS', latitude: 7.5048, longitude: 4.5130 },
  { id: 'ede-road', name: 'Ede Road / OAU Teaching Hospital Gate', area: 'Ile-Ife (Off-campus)', type: 'OFF_CAMPUS', zone: 'NEAR_OFF_CAMPUS', latitude: 7.5070, longitude: 4.5290 },
  { id: 'road-7', name: 'Road 7', area: 'Ile-Ife (Off-campus)', type: 'OFF_CAMPUS', zone: 'NEAR_OFF_CAMPUS', latitude: 7.5095, longitude: 4.5370 },
  { id: 'parakin', name: 'Parakin', area: 'Ile-Ife (Off-campus)', type: 'OFF_CAMPUS', zone: 'OFF_CAMPUS', latitude: 7.4955, longitude: 4.5285 },
  { id: 'lagere', name: 'Lagere', area: 'Ile-Ife (Off-campus)', type: 'OFF_CAMPUS', zone: 'OFF_CAMPUS', latitude: 7.4885, longitude: 4.5545 },
  { id: 'sabo', name: 'Sabo', area: 'Ile-Ife (Off-campus)', type: 'OFF_CAMPUS', zone: 'OFF_CAMPUS', latitude: 7.4905, longitude: 4.5610 },
  { id: 'off-campus', name: 'Off-Campus (Ile-Ife town)', area: 'Ile-Ife (Off-campus)', type: 'OFF_CAMPUS', zone: 'OFF_CAMPUS', latitude: 7.4960, longitude: 4.5460 },
]

// Straight-line distance in kilometres between two { latitude, longitude } points.
// Returns null if either point is missing coordinates.
export function distanceKm(a, b) {
  if (!a || !b) return null
  const values = [Number(a.latitude), Number(a.longitude), Number(b.latitude), Number(b.longitude)]
  if (values.some(v => !Number.isFinite(v))) return null

  const R = 6371
  const toRad = d => (d * Math.PI) / 180
  const dLat = toRad(values[2] - values[0])
  const dLon = toRad(values[3] - values[1])

  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(values[0])) * Math.cos(toRad(values[2])) * Math.sin(dLon / 2) ** 2

  return 2 * R * Math.asin(Math.sqrt(h))
}

// 0.43 -> "430 m", 1.234 -> "1.2 km"
export function formatDistance(km) {
  if (km === null || km === undefined || !Number.isFinite(Number(km))) return null
  const n = Number(km)
  if (n < 1) return `${Math.max(10, Math.round((n * 1000) / 10) * 10)} m`
  return `${n.toFixed(1)} km`
}

// Find the closest known campus/Ile-Ife location to given coordinates
export function findNearestKnownLocation(coords, locations = KNOWN_LOCATIONS) {
  if (!coords || coords.latitude == null || coords.longitude == null) return null
  const list = Array.isArray(locations) && locations.length ? locations : KNOWN_LOCATIONS
  let best = null
  let bestDist = Infinity
  for (const loc of list) {
    if (loc.latitude == null || loc.longitude == null) continue
    const d = distanceKm(coords, loc)
    if (d !== null && d < bestDist) {
      bestDist = d
      best = loc
    }
  }
  return best ? { location: best, distanceKm: bestDist } : null
}

// Free OpenStreetMap Nominatim reverse geocoding (no API key required)
export async function reverseGeocode(latitude, longitude) {
  try {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 5000)
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(latitude)}&lon=${encodeURIComponent(longitude)}&zoom=17&addressdetails=1`
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    })
    clearTimeout(timer)
    if (!res.ok) return null
    const data = await res.json()
    const addr = data?.address || {}
    const parts = [
      data?.name,
      addr.building || addr.amenity || addr.road || addr.neighbourhood || addr.suburb,
      addr.town || addr.city || addr.county,
    ].filter(Boolean)
    // Deduplicate adjacent identical tokens
    const unique = [...new Set(parts.map(s => String(s).trim()))]
    if (unique.length > 0) return unique.slice(0, 2).join(', ')
    if (data?.display_name) return data.display_name.split(',').slice(0, 2).join(',').trim()
    return null
  } catch {
    return null
  }
}

/**
 * Acquire a high-accuracy, verified browser GPS location.
 * Uses watchPosition to refine accuracy (rejecting stale cached fixes), then
 * resolves a verified human-readable location name via campus match + OSM reverse geocoding.
 */
export async function getVerifiedCurrentLocation(locationsList = KNOWN_LOCATIONS, onStatus = () => {}) {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    throw new Error('Your browser does not support location services. Please select or pin your location on the map.')
  }

  onStatus('Requesting GPS permission…')

  const bestFix = await new Promise((resolve, reject) => {
    let best = null
    let settled = false
    let watchId = null

    const finish = (pos) => {
      if (settled) return
      settled = true
      if (watchId !== null) navigator.geolocation.clearWatch(watchId)
      clearTimeout(maxTimer)
      resolve(pos)
    }

    const fail = (err) => {
      if (settled) return
      if (best) return finish(best)
      settled = true
      if (watchId !== null) navigator.geolocation.clearWatch(watchId)
      clearTimeout(maxTimer)
      if (err?.code === 1) {
        reject(new Error('Location permission was denied. Enable GPS/Location in your browser settings or pick a point on the map.'))
      } else if (err?.code === 2) {
        reject(new Error('GPS signal unavailable right now. Move near a window or pick your spot on the map.'))
      } else {
        reject(new Error('Location check timed out. Try again or pick your exact spot on the map.'))
      }
    }

    // Refine for up to 5.5s so laptops/phones lock onto a tighter fix
    const maxTimer = setTimeout(() => {
      if (best) finish(best)
      else {
        // Fallback single-shot with looser accuracy if high accuracy didn't respond in time
        navigator.geolocation.getCurrentPosition(
          (pos) => finish(pos),
          (err) => fail(err),
          { enableHighAccuracy: false, timeout: 6000, maximumAge: 30000 }
        )
      }
    }, 5500)

    watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const acc = pos.coords.accuracy
        if (!best || acc < best.coords.accuracy) {
          best = pos
          onStatus(`Refining location (±${Math.round(acc)}m)…`)
        }
        // Good enough lock — finish immediately
        if (acc <= 45) finish(pos)
      },
      (err) => {
        if (err.code === 1) fail(err)
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    )
  })

  const latitude = Number(bestFix.coords.latitude.toFixed(6))
  const longitude = Number(bestFix.coords.longitude.toFixed(6))
  const accuracy = Math.round(bestFix.coords.accuracy)

  onStatus('Verifying address…')

  const mergedKnown = [
    ...(Array.isArray(locationsList) ? locationsList : []),
    ...KNOWN_LOCATIONS,
  ]
  const nearest = findNearestKnownLocation({ latitude, longitude }, mergedKnown)

  // If within 250m of a known OAU hall/landmark/area, snap cleanly to its verified name
  let resolvedName = ''
  let matchedLocation = null
  if (nearest && nearest.distanceKm <= 0.25) {
    resolvedName = nearest.location.name
    matchedLocation = nearest.location
  } else {
    const geocoded = await reverseGeocode(latitude, longitude)
    if (geocoded) {
      resolvedName = geocoded
    } else if (nearest && nearest.distanceKm <= 3.0) {
      resolvedName = `Near ${nearest.location.name} (${formatDistance(nearest.distanceKm)})`
    } else {
      resolvedName = `Pinned Location (${latitude.toFixed(4)}, ${longitude.toFixed(4)})`
    }
  }

  const distFromOau = distanceKm({ latitude, longitude }, OAU_CENTER)
  const isCampus = distFromOau !== null && distFromOau <= 1.75

  return {
    name: resolvedName,
    latitude,
    longitude,
    accuracy,
    matchedLocation,
    nearestKnown: nearest,
    isCampus,
    verified: true,
    custom: !matchedLocation,
  }
}
