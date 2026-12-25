const express = require('express')
const router = express.Router()
const asyncHandler = require('express-async-handler')
const authenticate = require('../middleware/auth')
const requireRole = require('../middleware/requireRole')
const prisma = require('../utils/prisma')
const {
  DEFAULT_PICKUP_POINTS, getBulkSlots, rankPickupPoints,
} = require('../services/deliveryPricing.service')
const { ensureCodes, checkCode, markVerified } = require('../services/orderCodes.service')
const { notifyUser } = require('../controllers/notification.controller')
const { sendVerificationCodeEmail } = require('../services/emailService')

// Ensure default campus + Mayfair pickup points exist in DB
async function ensurePickupPoints() {
  const count = await prisma.pickupPoint.count()
  if (count === 0) {
    for (const pt of DEFAULT_PICKUP_POINTS) {
      await prisma.pickupPoint.upsert({
        where: { code: pt.code },
        update: {},
        create: pt,
      })
    }
  }
}

// ─────────────────────────────────────────────────────
// PUBLIC: PICKUP POINTS & BULK SLOTS
// ─────────────────────────────────────────────────────

// GET /api/pickup-points?lat=&lng=
router.get('/', asyncHandler(async (req, res) => {
  await ensurePickupPoints()

  const points = await prisma.pickupPoint.findMany({
    where: { isActive: true },
    orderBy: [{ zone: 'asc' }, { name: 'asc' }],
  })

  const lat = req.query.lat !== undefined && req.query.lat !== '' ? Number(req.query.lat) : null
  const lng = req.query.lng !== undefined && req.query.lng !== '' ? Number(req.query.lng) : null
  const buyerCoords = Number.isFinite(lat) && Number.isFinite(lng) ? { latitude: lat, longitude: lng } : null

  const ranked = buyerCoords ? rankPickupPoints(points, buyerCoords) : points.map(p => ({ ...p, distanceKm: null }))
  const slots = getBulkSlots()

  res.json({
    pickupPoints: ranked,
    closestPickupPoint: ranked[0] || null,
    slots,
  })
}))

// ─────────────────────────────────────────────────────
// PICKUP MANAGER PORTAL ROUTES
// ─────────────────────────────────────────────────────

// GET /api/pickup-points/manager/orders?slot=&status=
router.get('/manager/orders', authenticate, requireRole('PICKUP_MANAGER', 'ADMIN'), asyncHandler(async (req, res) => {
  const { slot, status, pickupPointId } = req.query
  const isAdmin = req.user.role === 'ADMIN'
  const manager = req.user.pickupManager

  if (!isAdmin && (!manager || !manager.isActive)) {
    return res.status(403).json({ error: 'Your pickup manager account is not active.' })
  }

  const targetHubId = isAdmin ? (pickupPointId || undefined) : manager.pickupPointId

  const where = {
    deliveryType: 'BULK',
    paymentStatus: { not: 'PENDING' },
    status: status ? status : { not: 'CANCELLED' },
    ...(targetHubId && { pickupPointId: targetHubId }),
    ...(slot && { pickupSlot: slot }),
  }

  const orders = await prisma.order.findMany({
    where,
    include: {
      vendor: { select: { id: true, storeName: true, hall: true } },
      buyer: { select: { id: true, fullName: true, email: true, phone: true } },
      pickupPoint: true,
      items: true,
    },
    orderBy: [{ createdAt: 'desc' }],
    take: 100,
  })

  res.json({
    pickupPoint: manager?.pickupPoint || null,
    manager: manager ? {
      id: manager.id,
      totalHandovers: manager.totalHandovers,
      pickupPoint: manager.pickupPoint,
    } : null,
    slots: getBulkSlots(),
    orders,
  })
}))

// POST /api/pickup-points/manager/orders/:id/arrive
// Mark a Bulk Delivery order as arrived at the pickup point -> ready for buyer collection
router.post('/manager/orders/:id/arrive', authenticate, requireRole('PICKUP_MANAGER', 'ADMIN'), asyncHandler(async (req, res) => {
  const order = await prisma.order.findUnique({
    where: { id: req.params.id },
    include: {
      buyer: { select: { id: true, email: true, fullName: true } },
      pickupPoint: true,
    },
  })

  if (!order) return res.status(404).json({ error: 'Order not found.' })
  if (order.deliveryType !== 'BULK') {
    return res.status(400).json({ error: 'Only Bulk Delivery orders can be checked into a pickup point.' })
  }
  if (req.user.role === 'PICKUP_MANAGER' && order.pickupPointId !== req.user.pickupManager?.pickupPointId) {
    return res.status(403).json({ error: 'This order belongs to a different pickup point.' })
  }
  if (!['PREPARING', 'READY_FOR_PICKUP', 'PICKED_UP'].includes(order.status)) {
    return res.status(400).json({ error: `Cannot check in order at status: ${order.status}.` })
  }

  const updated = await prisma.order.update({
    where: { id: order.id },
    data: {
      status: 'AT_PICKUP_POINT',
      arrivedAtHubAt: new Date(),
      ...(req.user.pickupManager ? { pickupManagerId: req.user.pickupManager.id } : {}),
    },
    include: {
      vendor: { select: { storeName: true, hall: true } },
      buyer: { select: { fullName: true, phone: true, email: true } },
      pickupPoint: true,
      items: true,
    },
  })

  // Ensure the 6-digit pickup verification code exists
  const codeRecord = await ensureCodes(prisma, order.id)

  const hubName = updated.pickupPoint?.name || updated.pickupPointName || updated.deliveryHall
  notifyUser(order.buyerId, {
    title: `Ready for pickup at ${hubName} (${order.orderNumber})`,
    message: `Your bulk order has arrived at ${hubName}${order.pickupSlotLabel ? ` (${order.pickupSlotLabel})` : ''}. Show your 6-digit verification code (${codeRecord.deliveryCode}) to the Pickup Manager to collect your items.`,
    type: 'ORDER',
    link: `/orders/${order.id}`,
    category: 'orderUpdates',
    skipEmail: true,
  }).catch(() => {})

  if (order.buyer?.email) {
    sendVerificationCodeEmail(order.buyer.email, {
      orderNumber: order.orderNumber,
      code: codeRecord.deliveryCode,
      deliveryType: 'BULK',
      pickupPointName: hubName,
      pickupSlotLabel: order.pickupSlotLabel,
      orderId: order.id,
      stage: 'arrived',
    }).catch(() => {})
  }

  res.json({
    order: updated,
    message: `Order checked into ${hubName}. Buyer has been notified in-app and via email with their pickup code.`,
  })
}))

// POST /api/pickup-points/manager/orders/:id/verify-pickup
// Pickup Manager enters the buyer's 6-digit code to verify handover at the hub
router.post('/manager/orders/:id/verify-pickup', authenticate, requireRole('PICKUP_MANAGER', 'ADMIN'), asyncHandler(async (req, res) => {
  const order = await prisma.order.findUnique({
    where: { id: req.params.id },
    include: { pickupPoint: true },
  })

  if (!order) return res.status(404).json({ error: 'Order not found.' })
  if (order.deliveryType !== 'BULK') {
    return res.status(400).json({ error: 'Only Bulk Delivery orders are verified by Pickup Managers.' })
  }
  if (req.user.role === 'PICKUP_MANAGER' && order.pickupPointId !== req.user.pickupManager?.pickupPointId) {
    return res.status(403).json({ error: 'This order belongs to a different pickup point.' })
  }
  if (!['AT_PICKUP_POINT', 'READY_FOR_PICKUP', 'PICKED_UP'].includes(order.status)) {
    return res.status(400).json({ error: `Cannot verify pickup at status: ${order.status}.` })
  }

  const check = await checkCode(order.id, 'delivery', req.body?.code)
  if (!check.ok) {
    return res.status(check.status).json({
      error: check.error,
      locked: !!check.locked,
      attemptsLeft: check.attemptsLeft ?? null,
    })
  }

  const ops = [
    prisma.order.update({
      where: { id: order.id },
      data: {
        status: 'DELIVERED_BY_RIDER',
        riderConfirmedAt: new Date(),
        ...(req.user.pickupManager ? { pickupManagerId: req.user.pickupManager.id } : {}),
      },
    }),
  ]

  if (req.user.pickupManager) {
    ops.push(
      prisma.pickupManager.update({
        where: { id: req.user.pickupManager.id },
        data: { totalHandovers: { increment: 1 } },
      })
    )
  }

  const [updated] = await prisma.$transaction(ops)
  await markVerified(order.id, 'delivery')

  const hubName = order.pickupPoint?.name || order.pickupPointName || 'Pickup Point'
  notifyUser(order.buyerId, {
    title: `Pickup Verified (${order.orderNumber})`,
    message: `Your pickup code was verified by the Pickup Manager at ${hubName}. Please tap "Confirm Receipt" on your order page to release escrow payment to the vendor.`,
    type: 'ORDER',
    link: `/orders/${order.id}`,
    category: 'orderUpdates',
  }).catch(() => {})

  res.json({
    order: updated,
    message: 'Buyer pickup code verified! Order handed over. Waiting for buyer to confirm receipt.',
  })
}))

// ─────────────────────────────────────────────────────
// ADMIN ROUTES — PICKUP POINTS & PICKUP MANAGERS
// ─────────────────────────────────────────────────────

// GET /api/pickup-points/admin/all
router.get('/admin/all', authenticate, requireRole('ADMIN'), asyncHandler(async (req, res) => {
  await ensurePickupPoints()
  const [pickupPoints, managers] = await Promise.all([
    prisma.pickupPoint.findMany({
      include: {
        _count: { select: { orders: true, managers: true } },
      },
      orderBy: [{ zone: 'asc' }, { name: 'asc' }],
    }),
    prisma.pickupManager.findMany({
      include: {
        user: { select: { id: true, fullName: true, email: true, phone: true } },
        pickupPoint: { select: { id: true, name: true, code: true, zone: true } },
      },
      orderBy: { createdAt: 'asc' },
    }),
  ])

  res.json({ pickupPoints, managers })
}))

// POST /api/pickup-points — Admin add pickup point
router.post('/', authenticate, requireRole('ADMIN'), asyncHandler(async (req, res) => {
  const { name, code, area, zone, address, landmark, latitude, longitude, bulkFee } = req.body
  if (!name || !address || latitude === undefined || longitude === undefined) {
    return res.status(400).json({ error: 'name, address, latitude, and longitude are required.' })
  }

  const cleanCode = (code || `HUB-${String(name).replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 8)}-${Date.now().toString().slice(-3)}`).toUpperCase()
  const point = await prisma.pickupPoint.create({
    data: {
      name: String(name).trim(),
      code: cleanCode,
      area: area?.trim() || (zone === 'OFF_CAMPUS' ? 'Ile-Ife (Off-campus)' : 'OAU Campus'),
      zone: zone === 'OFF_CAMPUS' ? 'OFF_CAMPUS' : 'CAMPUS',
      address: String(address).trim(),
      landmark: landmark?.trim() || null,
      latitude: Number(latitude),
      longitude: Number(longitude),
      bulkFee: Number(bulkFee) || (zone === 'OFF_CAMPUS' ? 250 : 150),
    },
  })

  res.status(201).json({ pickupPoint: point, message: 'Pickup point created.' })
}))

// PATCH /api/pickup-points/:id — Admin edit pickup point
router.patch('/:id', authenticate, requireRole('ADMIN'), asyncHandler(async (req, res) => {
  const { name, area, zone, address, landmark, latitude, longitude, bulkFee, isActive } = req.body
  const point = await prisma.pickupPoint.update({
    where: { id: req.params.id },
    data: {
      ...(name !== undefined && { name: String(name).trim() }),
      ...(area !== undefined && { area: String(area).trim() }),
      ...(zone !== undefined && { zone }),
      ...(address !== undefined && { address: String(address).trim() }),
      ...(landmark !== undefined && { landmark: landmark ? String(landmark).trim() : null }),
      ...(latitude !== undefined && { latitude: Number(latitude) }),
      ...(longitude !== undefined && { longitude: Number(longitude) }),
      ...(bulkFee !== undefined && { bulkFee: Number(bulkFee) }),
      ...(isActive !== undefined && { isActive: Boolean(isActive) }),
    },
  })
  res.json({ pickupPoint: point, message: 'Pickup point updated.' })
}))

// POST /api/pickup-points/managers — Admin assign a Pickup Manager to a hub (by existing user email OR firebaseUid)
router.post('/managers', authenticate, requireRole('ADMIN'), asyncHandler(async (req, res) => {
  const { email, firebaseUid, fullName, phone, pickupPointId } = req.body

  if (!email || !pickupPointId) {
    return res.status(400).json({ error: 'email and pickupPointId are required.' })
  }

  const hub = await prisma.pickupPoint.findUnique({ where: { id: pickupPointId } })
  if (!hub) return res.status(404).json({ error: 'Pickup point not found.' })

  const cleanEmail = String(email).trim().toLowerCase()
  let user = await prisma.user.findUnique({
    where: { email: cleanEmail },
    include: { pickupManager: true },
  })

  if (!user) {
    if (!fullName) {
      return res.status(400).json({ error: 'No existing user found with this email. Provide fullName (and optionally firebaseUid) to create the account.' })
    }
    user = await prisma.user.create({
      data: {
        firebaseUid: firebaseUid || `pending-pm-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        email: cleanEmail,
        fullName: String(fullName).trim(),
        phone: phone || null,
        role: 'PICKUP_MANAGER',
      },
      include: { pickupManager: true },
    })
  } else {
    user = await prisma.user.update({
      where: { id: user.id },
      data: {
        role: 'PICKUP_MANAGER',
        ...(fullName && { fullName: String(fullName).trim() }),
        ...(phone && { phone }),
      },
      include: { pickupManager: true },
    })
  }

  const manager = await prisma.pickupManager.upsert({
    where: { userId: user.id },
    update: { pickupPointId: hub.id, isActive: true },
    create: { userId: user.id, pickupPointId: hub.id, isActive: true },
    include: {
      user: { select: { id: true, fullName: true, email: true, phone: true } },
      pickupPoint: { select: { id: true, name: true, code: true, zone: true } },
    },
  })

  res.status(201).json({
    manager,
    message: `${user.fullName} is now Pickup Manager for ${hub.name}.`,
  })
}))

// PATCH /api/pickup-points/managers/:id/toggle-active
router.patch('/managers/:id/toggle-active', authenticate, requireRole('ADMIN'), asyncHandler(async (req, res) => {
  const existing = await prisma.pickupManager.findUnique({ where: { id: req.params.id } })
  if (!existing) return res.status(404).json({ error: 'Pickup manager not found.' })

  const updated = await prisma.pickupManager.update({
    where: { id: req.params.id },
    data: { isActive: !existing.isActive },
    include: { user: { select: { fullName: true } }, pickupPoint: { select: { name: true } } },
  })
  res.json({ manager: updated })
}))

// DELETE /api/pickup-points/managers/:id
router.delete('/managers/:id', authenticate, requireRole('ADMIN'), asyncHandler(async (req, res) => {
  const existing = await prisma.pickupManager.findUnique({ where: { id: req.params.id } })
  if (!existing) return res.status(404).json({ error: 'Pickup manager not found.' })

  await prisma.$transaction([
    prisma.pickupManager.delete({ where: { id: existing.id } }),
    prisma.user.update({ where: { id: existing.userId }, data: { role: 'BUYER' } }),
  ])

  res.json({ message: 'Pickup manager removed.' })
}))

module.exports = router
