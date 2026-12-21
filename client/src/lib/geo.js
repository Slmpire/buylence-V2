// Geographic utilities, reliable browser GPS acquisition, and free OSM search/reverse geocoding.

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

// Free OpenStreetMap Nominatim reverse geocoding (coordinates -> readable address)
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
    const unique = [...new Set(parts.map(s => String(s).trim()))]
    if (unique.length > 0) return unique.slice(0, 2).join(', ')
    if (data?.display_name) return data.display_name.split(',').slice(0, 2).join(',').trim()
    return null
  } catch {
    return null
  }
}

// Free OpenStreetMap Nominatim forward search (typed address -> matching places with coordinates)
// Biased around OAU / Ile-Ife, Nigeria so local results appear first.
export async function searchRemotePlaces(query) {
  const q = String(query || '').trim()
  if (q.length < 3) return []
  try {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 4500)
    const biasedQuery = /ile.?ife|oau|osun/i.test(q) ? q : `${q}, Ile-Ife, Nigeria`
    const url =
      `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(biasedQuery)}` +
      `&countrycodes=ng&viewbox=4.44,7.58,4.62,7.44&bounded=0&limit=5`
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    })
    clearTimeout(timer)
    if (!res.ok) return []
    const list = await res.json()
    if (!Array.isArray(list)) return []
    return list.map((item, idx) => {
      const shortName = item.name || item.display_name?.split(',')[0] || q
      const subArea = item.display_name?.split(',').slice(1, 3).join(',').trim() || 'Ile-Ife'
      return {
        id: `osm-${item.place_id || idx}`,
        name: shortName,
        area: subArea,
        latitude: Number(Number(item.lat).toFixed(6)),
        longitude: Number(Number(item.lon).toFixed(6)),
        remote: true,
      }
    })
  } catch {
    return []
  }
}

// Single-shot getCurrentPosition promise wrapper
function requestPosition(options) {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, options)
  })
}

/**
 * Reliable browser GPS location acquisition:
 * 1. Checks secure context & permission state so users get clear actionable feedback.
 * 2. Calls getCurrentPosition FIRST (reliably triggers the native browser permission prompt on all devices).
 * 3. Automatically falls back from high-accuracy GPS to standard Wi-Fi/network location if GPS times out
 *    or is unavailable indoors / on desktop laptops.
 * 4. Snaps to nearest known OAU landmark within 250m OR reverse-geocodes via free OpenStreetMap Nominatim.
 */
export async function getVerifiedCurrentLocation(locationsList = KNOWN_LOCATIONS, onStatus = () => {}) {
  if (typeof window !== 'undefined' && !window.isSecureContext && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1') {
    throw new Error('Location access requires HTTPS. Please type your location or pin it on the map.')
  }

  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    throw new Error('Your browser does not support automatic location. Type your location or tap the map instead.')
  }

  // Check if browser permission was previously blocked so we can tell the user clearly
  try {
    if (navigator.permissions?.query) {
      const perm = await navigator.permissions.query({ name: 'geolocation' })
      if (perm.state === 'denied') {
        throw new Error('Location access is blocked in your browser. Click the lock/site-settings icon in the address bar to allow Location, or simply type your address below.')
      }
    }
  } catch (err) {
    if (err?.message?.includes('blocked in your browser')) throw err
  }

  onStatus('Requesting location access…')

  let bestFix = null
  try {
    // Primary attempt: High-accuracy GPS (triggers native permission prompt immediately)
    bestFix = await requestPosition({
      enableHighAccuracy: true,
      timeout: 8000,
      maximumAge: 0,
    })
  } catch (highAccErr) {
    // Permission explicitly denied by user
    if (highAccErr?.code === 1) {
      throw new Error('Location permission was denied. Allow location access in your browser or type your address below.')
    }

    // Fallback: Standard Wi-Fi / Network positioning (critical for laptops & indoor phones)
    onStatus('Using network location…')
    try {
      bestFix = await requestPosition({
        enableHighAccuracy: false,
        timeout: 9000,
        maximumAge: 60000,
      })
    } catch (fallbackErr) {
      if (fallbackErr?.code === 1) {
        throw new Error('Location permission was denied. Allow location access or type your address below.')
      }
      throw new Error('Could not detect your GPS signal right now. Please type your location below or tap the map.')
    }
  }

  // If accuracy is coarse (> 90m), try a quick 2.5s refinement without risking failure
  if (bestFix.coords.accuracy > 90) {
    onStatus(`Refining accuracy (±${Math.round(bestFix.coords.accuracy)}m)…`)
    bestFix = await new Promise((resolve) => {
      let currentBest = bestFix
      const done = () => {
        if (watchId !== null) navigator.geolocation.clearWatch(watchId)
        clearTimeout(t)
        resolve(currentBest)
      }
      const t = setTimeout(done, 2500)
      const watchId = navigator.geolocation.watchPosition(
        (pos) => {
          if (pos.coords.accuracy < currentBest.coords.accuracy) currentBest = pos
          if (pos.coords.accuracy <= 45) done()
        },
        () => done(),
        { enableHighAccuracy: true, maximumAge: 0 }
      )
    })
  }

  const latitude = Number(bestFix.coords.latitude.toFixed(6))
  const longitude = Number(bestFix.coords.longitude.toFixed(6))
  const accuracy = Math.round(bestFix.coords.accuracy)

  onStatus('Finding your address…')

  const mergedKnown = [
    ...(Array.isArray(locationsList) ? locationsList : []),
    ...KNOWN_LOCATIONS,
  ]
  const nearest = findNearestKnownLocation({ latitude, longitude }, mergedKnown)

  let resolvedName = ''
  let matchedLocation = null
  if (nearest && nearest.distanceKm <= 0.25) {
    resolvedName = nearest.location.name
    matchedLocation = nearest.location
  } else {
    const geocoded = await reverseGeocode(latitude, longitude)
    if (geocoded) {
      resolvedName = geocoded
    } else if (nearest && nearest.distanceKm <= 4.0) {
      resolvedName = `Near ${nearest.location.name} (${formatDistance(nearest.distanceKm)})`
    } else {
      resolvedName = `My Location (${latitude.toFixed(4)}, ${longitude.toFixed(4)})`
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
