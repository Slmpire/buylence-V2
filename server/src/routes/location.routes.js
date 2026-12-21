const express = require('express')
const router = express.Router()
const asyncHandler = require('express-async-handler')
const authenticate = require('../middleware/auth')
const requireRole = require('../middleware/requireRole')
const prisma = require('../utils/prisma')
const {
  DEFAULT_LOCATIONS, DEFAULT_PICKUP_POINTS, getBulkSlots,
  resolveLocationMeta, calculateInstantFee, calculateBulkFee,
  calculateServiceFee, rankPickupPoints,
} = require('../services/deliveryPricing.service')

const TYPES = ['HALL', 'HOSTEL', 'FACULTY', 'GATE', 'LANDMARK', 'OFF_CAMPUS', 'OTHER']

// "" / null / undefined -> null, otherwise a number (NaN if invalid)
function toNum(v) {
  if (v === '' || v === null || v === undefined) return null
  return Number(v)
}

function validateCoords(latitude, longitude) {
  if (latitude === null && longitude === null) return null
  if (latitude === null || longitude === null) return 'Provide both latitude and longitude, or neither.'
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) return 'Latitude must be between -90 and 90.'
  if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) return 'Longitude must be between -180 and 180.'
  return null
}

// GET /api/locations
// Public — active locations for pickers (optional ?area= ?type= ?search=)
router.get('/', asyncHandler(async (req, res) => {
  const { area, type, search } = req.query

  const dbLocations = await prisma.location.findMany({
    where: {
      isActive: true,
      ...(area && { area }),
      ...(type && { type }),
      ...(search && { name: { contains: String(search), mode: 'insensitive' } }),
    },
    orderBy: [{ area: 'asc' }, { name: 'asc' }],
  })

  // Enrich any DB location missing coordinates with our known OAU/Ile-Ife coordinates
  const locations = dbLocations.map(l => {
    if (l.latitude != null && l.longitude != null) return l
    const fallback = DEFAULT_LOCATIONS.find(d => d.name.toLowerCase() === l.name.toLowerCase())
    return fallback ? { ...l, latitude: fallback.latitude, longitude: fallback.longitude } : l
  })

  res.json({ locations })
}))

// GET /api/locations/bulk-slots
// Public — open daily batch pickup windows (8am, 12pm, 3pm, 6pm) and order cutoffs
router.get('/bulk-slots', asyncHandler(async (req, res) => {
  res.json({ slots: getBulkSlots() })
}))

// POST /api/locations/quote
// Public — dynamic delivery fee & service fee quote for Instant vs Bulk delivery
// body: { vendorIds: string[], subtotal: number, deliveryHall, deliveryLat, deliveryLng, deliveryType, pickupPointId }
router.post('/quote', asyncHandler(async (req, res) => {
  const {
    vendorIds = [],
    subtotal = 0,
    deliveryHall = '',
    deliveryLat = null,
    deliveryLng = null,
    deliveryType = 'INSTANT',
    pickupPointId = null,
  } = req.body || {}

  const uniqueVendorIds = [...new Set((Array.isArray(vendorIds) ? vendorIds : []).filter(Boolean))]
  const [vendors, dbLocations, dbPickupPoints] = await Promise.all([
    uniqueVendorIds.length
      ? prisma.vendor.findMany({
          where: { id: { in: uniqueVendorIds } },
          select: { id: true, storeName: true, hall: true, latitude: true, longitude: true, deliveryFee: true },
        })
      : [],
    prisma.location.findMany({ where: { isActive: true } }),
    prisma.pickupPoint.findMany({ where: { isActive: true } }),
  ])

  const pickupPoints = dbPickupPoints.length ? dbPickupPoints : DEFAULT_PICKUP_POINTS.map((p, i) => ({ ...p, id: p.code || `default-${i}` }))
  const buyerMeta = resolveLocationMeta(deliveryHall, deliveryLat, deliveryLng, dbLocations)

  const rankedPoints = buyerMeta.latitude != null && buyerMeta.longitude != null
    ? rankPickupPoints(pickupPoints, buyerMeta)
    : pickupPoints.map(p => ({ ...p, distanceKm: null }))

  const chosenPoint =
    rankedPoints.find(p => p.id === pickupPointId || p.code === pickupPointId) ||
    rankedPoints[0] ||
    null

  const vendorList = vendors.length ? vendors : [{ id: 'default', storeName: 'Store', hall: 'Moremi Hall', deliveryFee: 200 }]

  // Calculate BOTH Instant and Bulk totals so UI can display real savings side-by-side
  const instantBreakdown = vendorList.map((v, idx) => {
    const vMeta = resolveLocationMeta(v.hall, v.latitude, v.longitude, dbLocations)
    const calc = calculateInstantFee({
      vendorMeta: vMeta,
      buyerMeta,
      vendorBaseFee: v.deliveryFee,
      stopIndex: idx,
    })
    return {
      vendorId: v.id,
      storeName: v.storeName,
      deliveryFee: calc.deliveryFee,
      distanceKm: calc.distanceKm,
      zone: calc.zone,
    }
  })

  const bulkBreakdown = vendorList.map((v, idx) => {
    const calc = calculateBulkFee({ pickupPoint: chosenPoint, stopIndex: idx })
    return {
      vendorId: v.id,
      storeName: v.storeName,
      deliveryFee: calc.deliveryFee,
      zone: calc.zone,
    }
  })

  const instantDeliveryTotal = instantBreakdown.reduce((s, x) => s + x.deliveryFee, 0)
  const bulkDeliveryTotal = bulkBreakdown.reduce((s, x) => s + x.deliveryFee, 0)
  const instantServiceFee = calculateServiceFee(Number(subtotal) || 0, 'INSTANT')
  const bulkServiceFee = calculateServiceFee(Number(subtotal) || 0, 'BULK')

  const isBulk = deliveryType === 'BULK'
  const deliveryFee = isBulk ? bulkDeliveryTotal : instantDeliveryTotal
  const serviceFee = isBulk ? bulkServiceFee : instantServiceFee
  const bulkSavings = Math.max(0, (instantDeliveryTotal + instantServiceFee) - (bulkDeliveryTotal + bulkServiceFee))

  res.json({
    deliveryType: isBulk ? 'BULK' : 'INSTANT',
    zone: buyerMeta.zone,
    buyerCoords: buyerMeta.latitude != null ? { latitude: buyerMeta.latitude, longitude: buyerMeta.longitude } : null,
    deliveryFee,
    serviceFee,
    breakdown: isBulk ? bulkBreakdown : instantBreakdown,
    comparison: {
      instant: { deliveryFee: instantDeliveryTotal, serviceFee: instantServiceFee, totalFees: instantDeliveryTotal + instantServiceFee },
      bulk: { deliveryFee: bulkDeliveryTotal, serviceFee: bulkServiceFee, totalFees: bulkDeliveryTotal + bulkServiceFee },
      bulkSavings,
    },
    closestPickupPoint: rankedPoints[0] || null,
    chosenPickupPoint: chosenPoint,
    pickupPoints: rankedPoints,
    slots: getBulkSlots(),
  })
}))

// GET /api/locations/admin/all
// Admin — every location, including hidden ones
router.get('/admin/all', authenticate, requireRole('ADMIN'), asyncHandler(async (req, res) => {
  const locations = await prisma.location.findMany({
    orderBy: [{ area: 'asc' }, { name: 'asc' }],
  })
  res.json({ locations })
}))

// POST /api/locations
// Admin — add a location
router.post('/', authenticate, requireRole('ADMIN'), asyncHandler(async (req, res) => {
  const { name, area, type } = req.body
  const latitude = toNum(req.body.latitude)
  const longitude = toNum(req.body.longitude)

  if (!name || !String(name).trim()) {
    return res.status(400).json({ error: 'A location name is required.' })
  }
  if (type && !TYPES.includes(type)) {
    return res.status(400).json({ error: `Type must be one of: ${TYPES.join(', ')}.` })
  }
  const coordError = validateCoords(latitude, longitude)
  if (coordError) return res.status(400).json({ error: coordError })

  const cleanName = String(name).trim()
  const existing = await prisma.location.findUnique({ where: { name: cleanName } })
  if (existing) return res.status(409).json({ error: 'A location with this name already exists.' })

  const location = await prisma.location.create({
    data: {
      name: cleanName,
      area: area?.trim() || 'OAU Campus',
      type: type || 'HALL',
      latitude,
      longitude,
    },
  })

  res.status(201).json({ location, message: 'Location added.' })
}))

// PATCH /api/locations/:id
// Admin — edit a location (or hide / show it with isActive)
router.patch('/:id', authenticate, requireRole('ADMIN'), asyncHandler(async (req, res) => {
  const existing = await prisma.location.findUnique({ where: { id: req.params.id } })
  if (!existing) return res.status(404).json({ error: 'Location not found.' })

  const { name, area, type, isActive } = req.body
  const hasCoords = 'latitude' in req.body || 'longitude' in req.body
  const latitude = hasCoords ? toNum(req.body.latitude) : existing.latitude
  const longitude = hasCoords ? toNum(req.body.longitude) : existing.longitude

  if (type && !TYPES.includes(type)) {
    return res.status(400).json({ error: `Type must be one of: ${TYPES.join(', ')}.` })
  }
  if (hasCoords) {
    const coordError = validateCoords(latitude, longitude)
    if (coordError) return res.status(400).json({ error: coordError })
  }

  let cleanName
  if (name !== undefined) {
    cleanName = String(name).trim()
    if (!cleanName) return res.status(400).json({ error: 'A location name is required.' })
    if (cleanName !== existing.name) {
      const clash = await prisma.location.findUnique({ where: { name: cleanName } })
      if (clash) return res.status(409).json({ error: 'A location with this name already exists.' })
    }
  }

  const location = await prisma.location.update({
    where: { id: req.params.id },
    data: {
      ...(cleanName !== undefined && { name: cleanName }),
      ...(area !== undefined && { area: area.trim() || 'OAU Campus' }),
      ...(type && { type }),
      ...(isActive !== undefined && { isActive: Boolean(isActive) }),
      ...(hasCoords && { latitude, longitude }),
    },
  })

  res.json({ location, message: 'Location updated.' })
}))

// DELETE /api/locations/:id
// Admin — remove a location. Orders and vendors keep the name as plain text, so nothing breaks.
router.delete('/:id', authenticate, requireRole('ADMIN'), asyncHandler(async (req, res) => {
  const existing = await prisma.location.findUnique({ where: { id: req.params.id } })
  if (!existing) return res.status(404).json({ error: 'Location not found.' })

  await prisma.location.delete({ where: { id: req.params.id } })
  res.json({ message: 'Location removed.' })
}))

module.exports = router