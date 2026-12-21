// Client-side mirror of server/src/services/deliveryPricing.service.js
// Keeps Checkout & Cart estimates instant and 100% consistent with server totals.

import { distanceKm, KNOWN_LOCATIONS, OAU_CENTER } from './geo'

export const DEFAULT_PICKUP_POINTS = [
  {
    id: 'HUB-SUB',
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
    id: 'HUB-MOREMI',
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
    id: 'HUB-AWO',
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
    id: 'HUB-ETF',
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
    id: 'HUB-BUKA',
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
    id: 'HUB-GATE',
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
    id: 'HUB-MAYFAIR',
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

export const BULK_SLOTS = [
  { id: '08:00', pickupHour: 8, cutoffHour: 7, pickupLabel: '8:00 AM', cutoffLabel: '7:00 AM' },
  { id: '12:00', pickupHour: 12, cutoffHour: 11, pickupLabel: '12:00 PM', cutoffLabel: '11:00 AM' },
  { id: '15:00', pickupHour: 15, cutoffHour: 14, pickupLabel: '3:00 PM', cutoffLabel: '2:00 PM' },
  { id: '18:00', pickupHour: 18, cutoffHour: 17, pickupLabel: '6:00 PM', cutoffLabel: '5:00 PM' },
]

function roundTo50(n) {
  return Math.round(n / 50) * 50
}

export function resolveLocationMeta(name, lat, lng, locations = KNOWN_LOCATIONS) {
  const numLat = lat !== null && lat !== undefined && lat !== '' ? Number(lat) : null
  const numLng = lng !== null && lng !== undefined && lng !== '' ? Number(lng) : null
  const hasCoords = Number.isFinite(numLat) && Number.isFinite(numLng)

  const key = String(name || '').trim().toLowerCase()
  const match = (locations || []).find(l => l.name.toLowerCase() === key)
    || KNOWN_LOCATIONS.find(l => l.name.toLowerCase() === key || (key && l.name.toLowerCase().includes(key)))

  const latitude = hasCoords ? numLat : (match?.latitude ?? null)
  const longitude = hasCoords ? numLng : (match?.longitude ?? null)

  let zone = match?.zone || null
  if (!zone) {
    if (match?.type === 'OFF_CAMPUS' || /off.?campus|mayfair|lagere|parakin|sabo|road 7|asherifa|damico|town/i.test(key)) {
      zone = /lagere|parakin|sabo|town/i.test(key) ? 'OFF_CAMPUS' : 'NEAR_OFF_CAMPUS'
    } else if (latitude !== null && longitude !== null) {
      const fromCenter = distanceKm({ latitude, longitude }, OAU_CENTER)
      if (fromCenter <= 1.7) zone = 'CAMPUS'
      else if (fromCenter <= 3.8) zone = 'NEAR_OFF_CAMPUS'
      else zone = 'OFF_CAMPUS'
    } else {
      zone = 'CAMPUS'
    }
  }

  return { name: name || '', latitude, longitude, zone }
}

export function getBulkSlots(now = new Date()) {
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
  const tomorrowDateStr = formatDateStr(new Date(Date.UTC(year, month, day + 1)))

  const slots = BULK_SLOTS.map(s => {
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

  return [...slots.filter(s => s.isOpenToday), ...slots.filter(s => !s.isOpenToday)]
}

export function calculateInstantFee({ vendorMeta, buyerMeta, vendorBaseFee = 200, stopIndex = 0 }) {
  const km = distanceKm(vendorMeta, buyerMeta)
  let fee

  if (km !== null) {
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
    if (buyerMeta.zone === 'OFF_CAMPUS') fee = 900
    else if (buyerMeta.zone === 'NEAR_OFF_CAMPUS') fee = 600
    else fee = Math.max(300, Number(vendorBaseFee) || 300)
  }

  if (typeof vendorBaseFee === 'number' && vendorBaseFee > fee && buyerMeta.zone === 'CAMPUS') {
    fee = vendorBaseFee
  }
  if (stopIndex > 0) fee = Math.max(200, roundTo50(fee * 0.8))
  fee = Math.min(fee, 2000)

  return { deliveryFee: fee, distanceKm: km !== null ? Number(km.toFixed(2)) : null, zone: buyerMeta.zone }
}

export function calculateBulkFee({ pickupPoint, stopIndex = 0 }) {
  const isOffCampus = pickupPoint?.zone === 'OFF_CAMPUS'
  const base = Number(pickupPoint?.bulkFee) || (isOffCampus ? 250 : 150)
  const fee = stopIndex > 0 ? (isOffCampus ? 150 : 100) : base
  return { deliveryFee: fee, zone: pickupPoint?.zone || 'CAMPUS' }
}

export function calculateServiceFee(subtotal, deliveryType = 'INSTANT') {
  if (!subtotal || subtotal <= 0) return 0
  if (deliveryType === 'BULK') {
    return Math.min(100, Math.max(30, Math.round(subtotal * 0.01 / 10) * 10))
  }
  return Math.min(200, Math.max(50, Math.round(subtotal * 0.02 / 10) * 10))
}

export function rankPickupPoints(points, buyerCoords) {
  const list = Array.isArray(points) && points.length ? points : DEFAULT_PICKUP_POINTS
  return list
    .map(pt => {
      const km = distanceKm(buyerCoords, { latitude: pt.latitude, longitude: pt.longitude })
      return { ...pt, distanceKm: km !== null ? Number(km.toFixed(2)) : null }
    })
    .sort((a, b) => {
      if (a.distanceKm === null && b.distanceKm === null) return 0
      if (a.distanceKm === null) return 1
      if (b.distanceKm === null) return -1
      return a.distanceKm - b.distanceKm
    })
}

export function formatCutoffCountdown(minutes) {
  if (!minutes || minutes <= 0) return 'Closed for today'
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  if (h > 0 && m > 0) return `${h}h ${m}m left`
  if (h > 0) return `${h}h left`
  return `${m}m left`
}
