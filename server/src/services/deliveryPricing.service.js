// Dynamic delivery pricing, OAU/Ile-Ife coordinate catalog, and Bulk Delivery slots.
// Designed for sustainable unit economics:
//  - Instant Delivery scales with real distance + zone (campus vs off-campus).
//  - Bulk Delivery consolidates orders into scheduled shuttle runs to central Pickup Points.

const DEFAULT_LOCATIONS = [
  // OAU Campus — Halls of Residence
  { name: 'Awo Hall', area: 'OAU Campus', type: 'HALL', zone: 'CAMPUS', latitude: 7.5150, longitude: 4.5162 },
  { name: 'Awolowo Hall', area: 'OAU Campus', type: 'HALL', zone: 'CAMPUS', latitude: 7.5150, longitude: 4.5162 },
  { name: 'Moremi Hall', area: 'OAU Campus', type: 'HALL', zone: 'CAMPUS', latitude: 7.5205, longitude: 4.5234 },
  { name: 'Fajuyi Hall', area: 'OAU Campus', type: 'HALL', zone: 'CAMPUS', latitude: 7.5208, longitude: 4.5210 },
  { name: 'Mozambique Hall', area: 'OAU Campus', type: 'HALL', zone: 'CAMPUS', latitude: 7.5164, longitude: 4.5176 },
  { name: 'Angola Hall', area: 'OAU Campus', type: 'HALL', zone: 'CAMPUS', latitude: 7.5142, longitude: 4.5152 },
  { name: 'ETF Hall', area: 'OAU Campus', type: 'HALL', zone: 'CAMPUS', latitude: 7.5168, longitude: 4.5146 },
  { name: 'Akintola Hall', area: 'OAU Campus', type: 'HALL', zone: 'CAMPUS', latitude: 7.5193, longitude: 4.5226 },
  { name: 'Alumni Hall', area: 'OAU Campus', type: 'HALL', zone: 'CAMPUS', latitude: 7.5215, longitude: 4.5245 },
  { name: 'PG Hall (Murtala Muhammed)', area: 'OAU Campus', type: 'HALL', zone: 'CAMPUS', latitude: 7.5240, longitude: 4.5255 },

  // OAU Campus — Central Landmarks, Faculties & Gates
  { name: 'Student Union Building (SUB)', area: 'OAU Campus', type: 'LANDMARK', zone: 'CAMPUS', latitude: 7.5177, longitude: 4.5210 },
  { name: 'New Bukateria / Central Market', area: 'OAU Campus', type: 'LANDMARK', zone: 'CAMPUS', latitude: 7.5186, longitude: 4.5201 },
  { name: 'Hezekiah Oluwasanmi Library', area: 'OAU Campus', type: 'LANDMARK', zone: 'CAMPUS', latitude: 7.5185, longitude: 4.5230 },
  { name: 'Faculty of Technology', area: 'OAU Campus', type: 'FACULTY', zone: 'CAMPUS', latitude: 7.5212, longitude: 4.5262 },
  { name: 'Faculty of Science', area: 'OAU Campus', type: 'FACULTY', zone: 'CAMPUS', latitude: 7.5190, longitude: 4.5248 },
  { name: 'Faculty of Social Sciences', area: 'OAU Campus', type: 'FACULTY', zone: 'CAMPUS', latitude: 7.5174, longitude: 4.5242 },
  { name: 'Main Gate (Campus Gate)', area: 'OAU Campus', type: 'GATE', zone: 'CAMPUS', latitude: 7.5194, longitude: 4.5276 },
  { name: 'Main Gate', area: 'OAU Campus', type: 'GATE', zone: 'CAMPUS', latitude: 7.5194, longitude: 4.5276 },
  { name: 'Road 1 / Maintenance', area: 'OAU Campus', type: 'GATE', zone: 'CAMPUS', latitude: 7.5136, longitude: 4.5295 },

  // Ile-Ife — Near & Central Off-Campus
  { name: 'Mayfair', area: 'Ile-Ife (Off-campus)', type: 'OFF_CAMPUS', zone: 'NEAR_OFF_CAMPUS', latitude: 7.4980, longitude: 4.5440 },
  { name: 'Mayfair Junction', area: 'Ile-Ife (Off-campus)', type: 'OFF_CAMPUS', zone: 'NEAR_OFF_CAMPUS', latitude: 7.4980, longitude: 4.5440 },
  { name: 'Asherifa', area: 'Ile-Ife (Off-campus)', type: 'OFF_CAMPUS', zone: 'NEAR_OFF_CAMPUS', latitude: 7.5082, longitude: 4.5086 },
  { name: 'Damico', area: 'Ile-Ife (Off-campus)', type: 'OFF_CAMPUS', zone: 'NEAR_OFF_CAMPUS', latitude: 7.5048, longitude: 4.5130 },
  { name: 'Ede Road / OAU Teaching Hospital Gate', area: 'Ile-Ife (Off-campus)', type: 'OFF_CAMPUS', zone: 'NEAR_OFF_CAMPUS', latitude: 7.5070, longitude: 4.5290 },
  { name: 'Road 7', area: 'Ile-Ife (Off-campus)', type: 'OFF_CAMPUS', zone: 'NEAR_OFF_CAMPUS', latitude: 7.5095, longitude: 4.5370 },
  { name: 'Parakin', area: 'Ile-Ife (Off-campus)', type: 'OFF_CAMPUS', zone: 'OFF_CAMPUS', latitude: 7.4955, longitude: 4.5285 },
  { name: 'Lagere', area: 'Ile-Ife (Off-campus)', type: 'OFF_CAMPUS', zone: 'OFF_CAMPUS', latitude: 7.4885, longitude: 4.5545 },
  { name: 'Sabo', area: 'Ile-Ife (Off-campus)', type: 'OFF_CAMPUS', zone: 'OFF_CAMPUS', latitude: 7.4905, longitude: 4.5610 },
  { name: 'Off-Campus (Ile-Ife town)', area: 'Ile-Ife (Off-campus)', type: 'OFF_CAMPUS', zone: 'OFF_CAMPUS', latitude: 7.4960, longitude: 4.5460 },
]

// Central Pickup Points for Bulk Delivery (around OAU Campus + Mayfair Central Off-Campus Hub)
const DEFAULT_PICKUP_POINTS = [
  {
    code: 'HUB-SUB',
    name: 'SUB Central Pickup Hub',
    area: 'OAU Campus',
    zone: 'CAMPUS',
    address: 'Student Union Building (SUB) Car Park, OAU Campus',
    landmark: 'Beside SUB Main Entrance',
    latitude: 7.5177,
    longitude: 4.5210,
    bulkFee: 150,
  },
  {
    code: 'HUB-MOREMI',
    name: 'Moremi / Fajuyi Junction Hub',
    area: 'OAU Campus',
    zone: 'CAMPUS',
    address: 'Moremi–Fajuyi Walkway Junction, OAU Campus',
    landmark: 'Front of Moremi Hall Gate',
    latitude: 7.5205,
    longitude: 4.5226,
    bulkFee: 150,
  },
  {
    code: 'HUB-AWO',
    name: 'Awo / Angola / Mozambique Hub',
    area: 'OAU Campus',
    zone: 'CAMPUS',
    address: 'Awolowo Hall Main Gate Plaza, OAU Campus',
    landmark: 'Opposite Awo Café',
    latitude: 7.5150,
    longitude: 4.5162,
    bulkFee: 150,
  },
  {
    code: 'HUB-ETF',
    name: 'ETF / PG Axis Hub',
    area: 'OAU Campus',
    zone: 'CAMPUS',
    address: 'ETF Hall Entrance Stand, OAU Campus',
    landmark: 'ETF Hall Security Post',
    latitude: 7.5168,
    longitude: 4.5146,
    bulkFee: 150,
  },
  {
    code: 'HUB-BUKA',
    name: 'New Bukateria Market Hub',
    area: 'OAU Campus',
    zone: 'CAMPUS',
    address: 'New Bukateria Commercial Area, OAU Campus',
    landmark: 'Central Market Bus Stop',
    latitude: 7.5186,
    longitude: 4.5201,
    bulkFee: 150,
  },
  {
    code: 'HUB-GATE',
    name: 'OAU Main Gate Hub',
    area: 'OAU Campus',
    zone: 'CAMPUS',
    address: 'OAU Main Gate Bus Terminal, Ile-Ife',
    landmark: 'Campus Gate Shuttle Park',
    latitude: 7.5194,
    longitude: 4.5276,
    bulkFee: 150,
  },
  {
    code: 'HUB-MAYFAIR',
    name: 'Mayfair Central Off-Campus Hub',
    area: 'Ile-Ife (Off-campus)',
    zone: 'OFF_CAMPUS',
    address: 'Mayfair Roundabout Commercial Plaza, Ile-Ife',
    landmark: 'Opposite Mayfair Bus Stop / Roundabout',
    latitude: 7.4980,
    longitude: 4.5440,
    bulkFee: 250,
  },
]

// Bulk delivery daily batch schedule (West Africa Time — UTC+1)
// Pickup times: 8am, 12pm, 3pm, 6pm; last time to make order is 1 hour prior to dispatch.
const BULK_SLOTS = [
  { id: '08:00', pickupHour: 8, cutoffHour: 7, pickupLabel: '8:00 AM', cutoffLabel: '7:00 AM' },
  { id: '12:00', pickupHour: 12, cutoffHour: 11, pickupLabel: '12:00 PM', cutoffLabel: '11:00 AM' },
  { id: '15:00', pickupHour: 15, cutoffHour: 14, pickupLabel: '3:00 PM', cutoffLabel: '2:00 PM' },
  { id: '18:00', pickupHour: 18, cutoffHour: 17, pickupLabel: '6:00 PM', cutoffLabel: '5:00 PM' },
]

// Haversine straight-line distance in km
function distanceKm(a, b) {
  if (!a || !b) return null
  const lat1 = Number(a.latitude)
  const lon1 = Number(a.longitude)
  const lat2 = Number(b.latitude)
  const lon2 = Number(b.longitude)
  if ([lat1, lon1, lat2, lon2].some(v => !Number.isFinite(v))) return null

  const R = 6371
  const toRad = d => (d * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLon = toRad(lon2 - lon1)
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

function roundTo50(n) {
  return Math.round(n / 50) * 50
}

// Resolve coordinates and zone for a named location when explicit lat/lng are missing
function resolveLocationMeta(name, lat, lng, dbLocations = []) {
  const numLat = lat !== null && lat !== undefined && lat !== '' ? Number(lat) : null
  const numLng = lng !== null && lng !== undefined && lng !== '' ? Number(lng) : null
  const hasCoords = Number.isFinite(numLat) && Number.isFinite(numLng)

  const key = String(name || '').trim().toLowerCase()
  const dbMatch = dbLocations.find(l => l.name.toLowerCase() === key)
  const fallbackMatch = DEFAULT_LOCATIONS.find(
    l => l.name.toLowerCase() === key || (key && l.name.toLowerCase().includes(key))
  )

  const latitude = hasCoords ? numLat : (dbMatch?.latitude ?? fallbackMatch?.latitude ?? null)
  const longitude = hasCoords ? numLng : (dbMatch?.longitude ?? fallbackMatch?.longitude ?? null)

  // Determine zone: OAU Campus center is around (7.5180, 4.5210), radius ~1.6 km
  let zone = fallbackMatch?.zone || null
  if (!zone) {
    if (dbMatch?.type === 'OFF_CAMPUS' || /off.?campus|mayfair|lagere|parakin|sabo|road 7|asherifa|damico|town/i.test(key)) {
      zone = /lagere|parakin|sabo|town/i.test(key) ? 'OFF_CAMPUS' : 'NEAR_OFF_CAMPUS'
    } else if (latitude !== null && longitude !== null) {
      const fromCampusCenter = distanceKm({ latitude, longitude }, { latitude: 7.5180, longitude: 4.5210 })
      if (fromCampusCenter <= 1.7) zone = 'CAMPUS'
      else if (fromCampusCenter <= 3.8) zone = 'NEAR_OFF_CAMPUS'
      else zone = 'OFF_CAMPUS'
    } else {
      zone = 'CAMPUS'
    }
  }

  return { name: name || '', latitude, longitude, zone }
}

/**
 * Get today's and tomorrow's Bulk Delivery batch slots in Africa/Lagos (WAT = UTC+1).
 */
function getBulkSlots(now = new Date()) {
  // Shift to WAT (UTC+1) for reliable Nigerian campus cutoff calculation
  const WAT_OFFSET_MS = 60 * 60 * 1000
  const watNow = new Date(now.getTime() + WAT_OFFSET_MS)
  const year = watNow.getUTCFullYear()
  const month = watNow.getUTCMonth()
  const day = watNow.getUTCDate()

  const formatDateStr = (d) => {
    const y = d.getUTCFullYear()
    const m = String(d.getUTCMonth() + 1).padStart(2, '0')
    const dd = String(d.getUTCDate()).padStart(2, '0')
    return `${y}-${m}-${dd}`
  }

  const todayDateStr = formatDateStr(watNow)
  const tomorrowWat = new Date(Date.UTC(year, month, day + 1))
  const tomorrowDateStr = formatDateStr(tomorrowWat)

  const slots = BULK_SLOTS.map(s => {
    // Cutoff timestamp in UTC = WAT hour - 1
    const cutoffUtc = new Date(Date.UTC(year, month, day, s.cutoffHour - 1, 0, 0))
    const pickupUtc = new Date(Date.UTC(year, month, day, s.pickupHour - 1, 0, 0))
    const isOpenToday = now.getTime() < cutoffUtc.getTime()
    const minutesUntilCutoff = isOpenToday
      ? Math.max(1, Math.round((cutoffUtc.getTime() - now.getTime()) / 60000))
      : 0

    return {
      id: s.id,
      pickupTime: s.pickupLabel,
      cutoffTime: s.cutoffLabel,
      date: isOpenToday ? todayDateStr : tomorrowDateStr,
      dayLabel: isOpenToday ? 'Today' : 'Tomorrow',
      isOpenToday,
      minutesUntilCutoff,
      cutoffAt: isOpenToday
        ? cutoffUtc.toISOString()
        : new Date(Date.UTC(year, month, day + 1, s.cutoffHour - 1, 0, 0)).toISOString(),
      pickupAt: isOpenToday
        ? pickupUtc.toISOString()
        : new Date(Date.UTC(year, month, day + 1, s.pickupHour - 1, 0, 0)).toISOString(),
      label: `${isOpenToday ? 'Today' : 'Tomorrow'} ${s.pickupLabel} (Order by ${s.cutoffLabel})`,
    }
  })

  // Sort so open today slots appear first, then tomorrow's slots in chronological order
  const openToday = slots.filter(s => s.isOpenToday)
  const tomorrow = slots.filter(s => !s.isOpenToday)
  return [...openToday, ...tomorrow]
}

/**
 * Dynamic Instant Delivery fee for a single vendor -> buyer route.
 * Business logic: covers rider fuel/effort based on distance & zone, never flat-loss on off-campus runs.
 */
function calculateInstantFee({ vendorMeta, buyerMeta, vendorBaseFee = 200, stopIndex = 0 }) {
  const km = distanceKm(vendorMeta, buyerMeta)
  let fee

  if (km !== null) {
    // Realistic road multiplier over straight-line distance (~1.28x on campus/Ile-Ife roads)
    const roadKm = km * 1.28

    if (buyerMeta.zone === 'CAMPUS' && vendorMeta.zone === 'CAMPUS') {
      if (roadKm < 0.5) fee = 250
      else if (roadKm < 1.2) fee = 350
      else if (roadKm < 2.2) fee = 450
      else fee = roundTo50(300 + roadKm * 100)
    } else if (buyerMeta.zone === 'NEAR_OFF_CAMPUS' || vendorMeta.zone === 'NEAR_OFF_CAMPUS') {
      fee = Math.max(550, roundTo50(350 + roadKm * 120))
    } else {
      fee = Math.max(800, roundTo50(450 + roadKm * 140))
    }
  } else {
    // Fallback when coordinates are unavailable: use zone tier
    if (buyerMeta.zone === 'OFF_CAMPUS') fee = 900
    else if (buyerMeta.zone === 'NEAR_OFF_CAMPUS') fee = 600
    else fee = Math.max(300, Number(vendorBaseFee) || 300)
  }

  // Respect higher vendor-specific fee if the vendor handles bulky/specialized goods
  if (typeof vendorBaseFee === 'number' && vendorBaseFee > fee && buyerMeta.zone === 'CAMPUS') {
    fee = vendorBaseFee
  }

  // Multi-store cart efficiency: 20% off additional vendor stops (minimum ₦200)
  if (stopIndex > 0) {
    fee = Math.max(200, roundTo50(fee * 0.8))
  }

  // Sensible cap for Ile-Ife town
  fee = Math.min(fee, 2000)

  return {
    deliveryFee: fee,
    distanceKm: km !== null ? Number(km.toFixed(2)) : null,
    zone: buyerMeta.zone,
  }
}

/**
 * Bulk Delivery fee for a vendor order going to a central Pickup Point.
 * Shared shuttle economics: much cheaper for students, profitable per batch.
 */
function calculateBulkFee({ pickupPoint, stopIndex = 0 }) {
  const isOffCampus = pickupPoint?.zone === 'OFF_CAMPUS'
  const base = Number(pickupPoint?.bulkFee) || (isOffCampus ? 250 : 150)
  const fee = stopIndex > 0 ? (isOffCampus ? 150 : 100) : base
  return {
    deliveryFee: fee,
    zone: pickupPoint?.zone || 'CAMPUS',
  }
}

/**
 * Transparent platform service fee (sustainable business margin).
 * Instant: 2% of subtotal (min ₦50, max ₦200)
 * Bulk: 1% of subtotal (min ₦30, max ₦100)
 */
function calculateServiceFee(subtotal, deliveryType = 'INSTANT') {
  if (!subtotal || subtotal <= 0) return 0
  if (deliveryType === 'BULK') {
    return Math.min(100, Math.max(30, Math.round(subtotal * 0.01 / 10) * 10))
  }
  return Math.min(200, Math.max(50, Math.round(subtotal * 0.02 / 10) * 10))
}

/**
 * Sort pickup points nearest-first from buyer coordinates and annotate distance.
 */
function rankPickupPoints(pickupPoints, buyerCoords) {
  return pickupPoints
    .map(pt => {
      const km = distanceKm(buyerCoords, { latitude: pt.latitude, longitude: pt.longitude })
      return {
        ...pt,
        distanceKm: km !== null ? Number(km.toFixed(2)) : null,
      }
    })
    .sort((a, b) => {
      if (a.distanceKm === null && b.distanceKm === null) return 0
      if (a.distanceKm === null) return 1
      if (b.distanceKm === null) return -1
      return a.distanceKm - b.distanceKm
    })
}

module.exports = {
  DEFAULT_LOCATIONS,
  DEFAULT_PICKUP_POINTS,
  BULK_SLOTS,
  distanceKm,
  resolveLocationMeta,
  getBulkSlots,
  calculateInstantFee,
  calculateBulkFee,
  calculateServiceFee,
  rankPickupPoints,
}
