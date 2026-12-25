const express = require('express')
const router = express.Router()
const authenticate = require('../middleware/auth')
const requireRole = require('../middleware/requireRole')
const asyncHandler = require('express-async-handler')
const prisma = require('../utils/prisma')
const { releaseEscrow } = require('../services/escrow.service')
const { revertExpiredClaims } = require('../services/claimExpiry.service')
const { notifyUser } = require('../controllers/notification.controller')
const { notifyRidersOfPickup } = require('../services/orderNotifications')
const { syncProductMirror, withDeal } = require('../services/productUnits')
const { cancelExpiredUnpaidOrders } = require('../services/orderExpiry.service')
const {
  ensureCodes, checkCode, markVerified, regenerateCode, describeCodes,
} = require('../services/orderCodes.service')
const {
  DEFAULT_PICKUP_POINTS, resolveLocationMeta, getBulkSlots,
  calculateInstantFee, calculateBulkFee, calculateServiceFee,
} = require('../services/deliveryPricing.service')
const { sendVerificationCodeEmail, sendEscrowReleasedEmail } = require('../services/emailService')

class StockError extends Error {}

const MAX_STORES_PER_CHECKOUT = 5

function generateOrderNumber() {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
  let suffix = ''
  for (let i = 0; i < 6; i++) suffix += chars[Math.floor(Math.random() * chars.length)]
  return `BUY-${suffix}`
}

// Which part this person plays in the order
function roleFor(order, user) {
  if (order.buyerId === user.id) return 'buyer'
  if (user.vendor && order.vendorId === user.vendor.id) return 'vendor'
  if (user.rider && order.riderId === user.rider.id) return 'rider'
  if (user.pickupManager && order.pickupPointId && order.pickupPointId === user.pickupManager.pickupPointId) return 'pickup_manager'
  if (user.role === 'ADMIN') return 'admin'
  return null
}

// ─────────────────────────────────────────────────────
// SPECIFIC NAMED ROUTES FIRST — before /:id
// ─────────────────────────────────────────────────────

// GET /api/orders/admin/all — admin only
router.get('/admin/all', authenticate, requireRole('ADMIN'), asyncHandler(async (req, res) => {
  const orders = await prisma.order.findMany({
    include: {
      vendor: { select: { storeName: true, hall: true } },
      buyer: { select: { fullName: true, email: true } },
      pickupPoint: { select: { id: true, name: true, zone: true } },
      paymentGroup: { select: { id: true, status: true, paymentMethod: true, transferNote: true, transferSubmittedAt: true } },
      items: { select: { name: true, quantity: true, price: true, unitLabel: true } },
    },
    orderBy: { createdAt: 'desc' },
    take: 100,
  })
  res.json({ orders, total: orders.length })
}))

// GET /api/orders/vendor/all — vendor only
router.get('/vendor/all', authenticate, requireRole('VENDOR'), asyncHandler(async (req, res) => {
  const { status, page = 1, limit = 20 } = req.query
  const skip = (Number(page) - 1) * Number(limit)

  // A store only sees an order once it is paid. (Older pay-on-delivery orders still show.)
  const where = {
    vendorId: req.user.vendor.id,
    OR: [
      { paymentMethod: 'PAY_ON_DELIVERY' },
      { paymentStatus: { not: 'PENDING' } },
    ],
    ...(status && { status }),
  }

  const [orders, total] = await Promise.all([
    prisma.order.findMany({
      where,
      include: {
        items: true,
        buyer: { select: { fullName: true, phone: true, hall: true, room: true } },
        rider: { select: { user: { select: { fullName: true, phone: true } } } },
        pickupPoint: { select: { id: true, name: true, address: true, zone: true } },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: Number(limit),
    }),
    prisma.order.count({ where }),
  ])

  res.json({ orders, total, page: Number(page), pages: Math.ceil(total / Number(limit)) })
}))

// GET /api/orders/rider/pool — rider only (Instant Delivery orders ready for pickup)
router.get('/rider/pool', authenticate, requireRole('RIDER'), asyncHandler(async (req, res) => {
  await revertExpiredClaims()

  const orders = await prisma.order.findMany({
    where: { status: 'READY_FOR_PICKUP', deliveryType: 'INSTANT' },
    include: {
      vendor: { select: { storeName: true, hall: true } },
      buyer: { select: { fullName: true, hall: true, room: true } },
      items: true,
    },
    orderBy: { readyForPickupAt: 'asc' },
  })

  res.json({ orders })
}))

// GET /api/orders/rider/my-deliveries — rider only
router.get('/rider/my-deliveries', authenticate, requireRole('RIDER'), asyncHandler(async (req, res) => {
  await revertExpiredClaims()

  const orders = await prisma.order.findMany({
    where: {
      riderId: req.user.rider.id,
      status: { in: ['ASSIGNED_TO_RIDER', 'PICKED_UP'] },
    },
    include: {
      vendor: { select: { storeName: true, hall: true } },
      buyer: { select: { fullName: true, phone: true, hall: true, room: true } },
      items: true,
    },
    orderBy: { claimedAt: 'asc' },
  })

  res.json({ orders })
}))

// GET /api/orders/group/:id — one payment and all the orders it covers (buyer or admin)
router.get('/group/:id', authenticate, asyncHandler(async (req, res) => {
  await cancelExpiredUnpaidOrders()

  const group = await prisma.paymentGroup.findUnique({
    where: { id: req.params.id },
    include: {
      orders: {
        include: {
          items: { include: { product: { select: { name: true, images: true } } } },
          vendor: { select: { storeName: true, hall: true, logoUrl: true } },
        },
        orderBy: { createdAt: 'asc' },
      },
    },
  })

  if (!group) return res.status(404).json({ error: 'Payment not found.' })
  if (group.buyerId !== req.user.id && req.user.role !== 'ADMIN') {
    return res.status(403).json({ error: 'Access denied.' })
  }

  res.json({ group, orders: group.orders })
}))

// ─────────────────────────────────────────────────────
// BUYER ROUTES
// ─────────────────────────────────────────────────────

// POST /api/orders/checkout   (and the older POST /api/orders, which does the same thing)
// items: [{ productId, unitId?, quantity }]  — products may come from several stores.
// Supports INSTANT (direct rider) and BULK (central pickup point + scheduled batch slot).
// Payment methods: PAYSTACK, BANK_TRANSFER (free escrow), or OPAY.
async function createCheckout(req, res) {
  const {
    items, deliveryHall, deliveryRoom,
    deliveryLat, deliveryLng,
    deliveryType = 'INSTANT',
    pickupPointId = null,
    pickupSlot = null,
    recipientName, recipientPhone, paymentMethod,
  } = req.body

  const mode = deliveryType === 'BULK' ? 'BULK' : 'INSTANT'

  if (!items?.length || !recipientName || !recipientPhone || !paymentMethod) {
    return res.status(400).json({ error: 'items, recipientName, recipientPhone, and paymentMethod are required.' })
  }
  if (mode === 'INSTANT' && !String(deliveryHall || '').trim()) {
    return res.status(400).json({ error: 'Please select or enter your delivery location.' })
  }
  if (!['PAYSTACK', 'OPAY', 'BANK_TRANSFER'].includes(paymentMethod)) {
    return res.status(400).json({ error: 'Please pay with Paystack, Bank Transfer (Escrow), or OPay.' })
  }

  // Validate Bulk Delivery pickup point + batch slot
  let chosenPickupPoint = null
  let chosenSlot = null
  if (mode === 'BULK') {
    // Ensure default pickup points exist in DB
    const hubCount = await prisma.pickupPoint.count()
    if (hubCount === 0) {
      for (const pt of DEFAULT_PICKUP_POINTS) {
        await prisma.pickupPoint.upsert({ where: { code: pt.code }, update: {}, create: pt })
      }
    }

    if (pickupPointId) {
      chosenPickupPoint = await prisma.pickupPoint.findFirst({
        where: { OR: [{ id: pickupPointId }, { code: pickupPointId }], isActive: true },
      })
    }
    if (!chosenPickupPoint) {
      return res.status(400).json({ error: 'Please select a valid central pickup point for Bulk Delivery.' })
    }

    const openSlots = getBulkSlots()
    chosenSlot = openSlots.find(s => s.id === pickupSlot) || openSlots[0]
    if (!chosenSlot) {
      return res.status(400).json({ error: 'Please choose an available pickup time slot.' })
    }
  }

  const requested = items.map(i => ({
    productId: i.productId,
    unitId: i.unitId || null,
    unitLabel: i.unitLabel || null,
    quantity: Number(i.quantity),
  }))
  if (requested.some(i => !i.productId || !Number.isInteger(i.quantity) || i.quantity < 1)) {
    return res.status(400).json({ error: 'Invalid item quantity.' })
  }

  const productIds = [...new Set(requested.map(i => i.productId))]
  const [products, dbLocations] = await Promise.all([
    prisma.product.findMany({
      where: { id: { in: productIds }, isActive: true },
      include: {
        units: { where: { isActive: true }, orderBy: { sortOrder: 'asc' } },
        vendor: { select: { id: true, storeName: true, hall: true, latitude: true, longitude: true, deliveryFee: true } },
      },
    }),
    prisma.location.findMany({ where: { isActive: true } }),
  ])

  if (products.length !== productIds.length) {
    return res.status(400).json({ error: 'One or more products are unavailable.' })
  }

  // Match every requested line to an active option OR legacy product stock/price
  const lines = []
  const neededUnits = new Map() // unitId -> total quantity wanted
  const neededLegacy = new Map() // productId -> total quantity wanted (when product has no ProductUnit rows)

  for (const item of requested) {
    const product = products.find(p => p.id === item.productId)

    if (product.units && product.units.length > 0) {
      let rawUnit = item.unitId ? product.units.find(u => u.id === item.unitId) : null
      if (!rawUnit && item.unitLabel) {
        const key = String(item.unitLabel).trim().toLowerCase()
        rawUnit = product.units.find(u => u.label.trim().toLowerCase() === key) || null
      }
      if (!rawUnit) rawUnit = product.units.find(u => u.stock > 0) || product.units[0]

      const unit = withDeal(rawUnit)
      lines.push({ product, unit, legacy: false, quantity: item.quantity })
      neededUnits.set(unit.id, (neededUnits.get(unit.id) || 0) + item.quantity)
    } else {
      const label = String(product.unit || 'Piece').replace(/^per\s+/i, '').trim() || 'Piece'
      const unit = { id: null, label, price: product.price, stock: product.stock ?? 0 }
      lines.push({ product, unit, legacy: true, quantity: item.quantity })
      neededLegacy.set(product.id, (neededLegacy.get(product.id) || 0) + item.quantity)
    }
  }

  // Friendly stock checks before touching DB
  for (const [unitId, qty] of neededUnits) {
    const line = lines.find(l => !l.legacy && l.unit.id === unitId)
    if (line.unit.stock < qty) {
      const left = line.unit.stock
      return res.status(409).json({
        error: left === 0
          ? `${line.product.name} (${line.unit.label}) is out of stock.`
          : `Only ${left} ${line.unit.label} of ${line.product.name} left.`,
      })
    }
  }
  for (const [productId, qty] of neededLegacy) {
    const line = lines.find(l => l.legacy && l.product.id === productId)
    if (line.unit.stock < qty) {
      const left = line.unit.stock
      return res.status(409).json({
        error: left === 0
          ? `${line.product.name} is out of stock.`
          : `Only ${left} of ${line.product.name} left.`,
      })
    }
  }

  // One order per store
  const byVendor = new Map()
  for (const line of lines) {
    const v = line.product.vendor
    if (!byVendor.has(v.id)) byVendor.set(v.id, { vendor: v, lines: [] })
    byVendor.get(v.id).lines.push(line)
  }
  if (byVendor.size > MAX_STORES_PER_CHECKOUT) {
    return res.status(400).json({ error: `You can order from up to ${MAX_STORES_PER_CHECKOUT} stores at once.` })
  }

  const effectiveHall = mode === 'BULK'
    ? chosenPickupPoint.name
    : String(deliveryHall).trim()

  const buyerMeta = resolveLocationMeta(
    effectiveHall,
    mode === 'BULK' ? chosenPickupPoint.latitude : deliveryLat,
    mode === 'BULK' ? chosenPickupPoint.longitude : deliveryLng,
    dbLocations
  )

  const prepared = [...byVendor.values()].map(({ vendor, lines: vendorLines }, stopIdx) => {
    const orderItems = vendorLines.map(({ product, unit, quantity }) => ({
      productId: product.id,
      productUnitId: unit.id,
      unitLabel: unit.label,
      name: product.name,
      price: unit.price,
      quantity,
    }))
    const subtotal = orderItems.reduce((sum, i) => sum + i.price * i.quantity, 0)

    let deliveryFee
    let distKm = null
    if (mode === 'BULK') {
      const bulkCalc = calculateBulkFee({ pickupPoint: chosenPickupPoint, stopIndex: stopIdx })
      deliveryFee = bulkCalc.deliveryFee
    } else {
      const vendorMeta = resolveLocationMeta(vendor.hall, vendor.latitude, vendor.longitude, dbLocations)
      const instCalc = calculateInstantFee({
        vendorMeta,
        buyerMeta,
        vendorBaseFee: vendor.deliveryFee,
        stopIndex: stopIdx,
      })
      deliveryFee = instCalc.deliveryFee
      distKm = instCalc.distanceKm
    }

    const serviceFee = calculateServiceFee(subtotal, mode)
    return {
      vendor,
      orderItems,
      subtotal,
      deliveryFee,
      serviceFee,
      distanceKm: distKm,
      total: subtotal + deliveryFee + serviceFee,
    }
  })

  const groupTotal = prepared.reduce((sum, p) => sum + p.total, 0)

  let result
  try {
    result = await prisma.$transaction(async (tx) => {
      for (const [unitId, qty] of neededUnits) {
        const taken = await tx.productUnit.updateMany({
          where: { id: unitId, isActive: true, stock: { gte: qty } },
          data: { stock: { decrement: qty } },
        })
        if (taken.count === 0) {
          throw new StockError('Some items just sold out. Please refresh your cart and try again.')
        }
      }
      for (const [productId, qty] of neededLegacy) {
        const taken = await tx.product.updateMany({
          where: { id: productId, isActive: true, stock: { gte: qty } },
          data: { stock: { decrement: qty } },
        })
        if (taken.count === 0) {
          throw new StockError('Some items just sold out. Please refresh your cart and try again.')
        }
      }

      for (const productId of productIds) {
        if (!neededLegacy.has(productId)) await syncProductMirror(tx, productId)
      }

      const group = await tx.paymentGroup.create({
        data: { buyerId: req.user.id, paymentMethod, total: groupTotal },
      })

      const orders = []
      for (const p of prepared) {
        const order = await tx.order.create({
          data: {
            orderNumber: generateOrderNumber(),
            buyerId: req.user.id,
            vendorId: p.vendor.id,
            deliveryType: mode,
            pickupPointId: mode === 'BULK' ? chosenPickupPoint.id : null,
            pickupPointName: mode === 'BULK' ? chosenPickupPoint.name : null,
            pickupSlot: mode === 'BULK' ? chosenSlot.id : null,
            pickupSlotLabel: mode === 'BULK' ? chosenSlot.label : null,
            pickupDate: mode === 'BULK' ? chosenSlot.date : null,
            pickupCutoffAt: mode === 'BULK' ? new Date(chosenSlot.cutoffAt) : null,
            deliveryHall: effectiveHall,
            deliveryRoom: mode === 'BULK' ? (chosenPickupPoint.address || deliveryRoom || '') : (deliveryRoom || ''),
            deliveryLatitude: buyerMeta.latitude,
            deliveryLongitude: buyerMeta.longitude,
            distanceKm: p.distanceKm,
            recipientName,
            recipientPhone,
            subtotal: p.subtotal,
            deliveryFee: p.deliveryFee,
            serviceFee: p.serviceFee,
            total: p.total,
            paymentMethod,
            paymentStatus: 'PENDING',
            paystackRef: null,
            status: 'PLACED',
            paymentGroupId: group.id,
            items: { create: p.orderItems },
          },
          include: {
            items: true,
            vendor: { select: { storeName: true, hall: true } },
            pickupPoint: true,
          },
        })
        orders.push(order)
      }

      return { group, orders }
    })
  } catch (err) {
    if (err instanceof StockError) return res.status(409).json({ error: err.message })
    throw err
  }

  const { group, orders } = result
  const stores = orders.map(o => o.vendor.storeName)

  const modeSummary = mode === 'BULK'
    ? `Bulk Pickup at ${chosenPickupPoint.name} (${chosenSlot.label})`
    : `Instant Delivery to ${effectiveHall}`

  notifyUser(req.user.id, {
    title: orders.length > 1 ? `Orders Placed (${orders.length} stores)` : `Order Placed (${orders[0].orderNumber})`,
    message: orders.length > 1
      ? `Your ${modeSummary} orders from ${stores.join(', ')} are waiting for payment.`
      : `Your ${modeSummary} order from ${stores[0]} is waiting for payment.`,
    type: 'ORDER',
    link: orders.length > 1 ? '/orders' : `/orders/${orders[0].id}`,
    category: 'orderUpdates',
  }).catch(() => {})

  res.status(201).json({ group, orders, order: orders[0] })
}

router.post('/checkout', authenticate, requireRole('BUYER', 'VENDOR', 'RIDER', 'PICKUP_MANAGER', 'ADMIN'), asyncHandler(createCheckout))
router.post('/', authenticate, requireRole('BUYER', 'VENDOR', 'RIDER', 'PICKUP_MANAGER', 'ADMIN'), asyncHandler(createCheckout))

// GET /api/orders — buyer's own orders
router.get('/', authenticate, asyncHandler(async (req, res) => {
  await cancelExpiredUnpaidOrders()

  const { status, page = 1, limit = 10 } = req.query
  const skip = (Number(page) - 1) * Number(limit)

  const where = {
    buyerId: req.user.id,
    ...(status && { status }),
  }

  const [orders, total] = await Promise.all([
    prisma.order.findMany({
      where,
      include: {
        items: { include: { product: { select: { images: true } } } },
        vendor: { select: { storeName: true, hall: true, logoUrl: true } },
        rider: { select: { user: { select: { fullName: true, phone: true } } } },
        pickupPoint: true,
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: Number(limit),
    }),
    prisma.order.count({ where }),
  ])

  res.json({ orders, total, page: Number(page), pages: Math.ceil(total / Number(limit)) })
}))

// GET /api/orders/:id/codes — the pickup / delivery code this person is allowed to see.
// Vendors see the pickup code, buyers see the delivery code, riders never see a code.
router.get('/:id/codes', authenticate, asyncHandler(async (req, res) => {
  const order = await prisma.order.findUnique({
    where: { id: req.params.id },
    include: { code: true },
  })
  if (!order) return res.status(404).json({ error: 'Order not found.' })

  const role = roleFor(order, req.user)
  if (!role) return res.status(403).json({ error: 'Access denied.' })

  res.json({ codes: describeCodes(order, role) })
}))

// POST /api/orders/:id/codes/regenerate — the owner gets a fresh code (and a fresh set of tries)
router.post('/:id/codes/regenerate', authenticate, asyncHandler(async (req, res) => {
  const order = await prisma.order.findUnique({
    where: { id: req.params.id },
    include: { code: true },
  })
  if (!order) return res.status(404).json({ error: 'Order not found.' })

  const role = roleFor(order, req.user)
  if (role !== 'vendor' && role !== 'buyer') {
    return res.status(403).json({ error: 'Only the store or the customer can renew a code.' })
  }
  if (!order.code) return res.status(400).json({ error: 'This order does not use codes.' })

  const kind = role === 'vendor' ? 'pickup' : 'delivery'
  const allowedStatuses = kind === 'pickup'
    ? ['READY_FOR_PICKUP', 'ASSIGNED_TO_RIDER']
    : ['ASSIGNED_TO_RIDER', 'PICKED_UP', 'AT_PICKUP_POINT', 'READY_FOR_PICKUP']

  if (!allowedStatuses.includes(order.status)) {
    return res.status(400).json({ error: 'A new code is not needed at this stage.' })
  }
  if (kind === 'pickup' ? order.code.pickupVerifiedAt : order.code.deliveryVerifiedAt) {
    return res.status(400).json({ error: 'This step is already confirmed.' })
  }

  await regenerateCode(order.id, kind)

  const fresh = await prisma.order.findUnique({
    where: { id: order.id },
    include: { code: true, buyer: { select: { email: true } } },
  })

  // If the buyer regenerated their delivery/pickup code, email the new code right away too!
  if (kind === 'delivery' && fresh?.buyer?.email && fresh?.code?.deliveryCode) {
    sendVerificationCodeEmail(fresh.buyer.email, {
      orderNumber: fresh.orderNumber,
      code: fresh.code.deliveryCode,
      deliveryType: fresh.deliveryType,
      pickupPointName: fresh.pickupPointName || fresh.deliveryHall,
      pickupSlotLabel: fresh.pickupSlotLabel,
      orderId: fresh.id,
      stage: fresh.status === 'AT_PICKUP_POINT' ? 'arrived' : 'ready',
    }).catch(() => {})
  }

  res.json({ codes: describeCodes(fresh, role), message: 'Here is your new code (also sent to your email).' })
}))

// GET /api/orders/:id — MUST be after all named GET routes
router.get('/:id', authenticate, asyncHandler(async (req, res) => {
  await cancelExpiredUnpaidOrders()

  const order = await prisma.order.findUnique({
    where: { id: req.params.id },
    include: {
      items: { include: { product: { select: { name: true, images: true, unit: true } } } },
      vendor: { select: { storeName: true, hall: true, logoUrl: true, deliveryFee: true, rating: true } },
      buyer: { select: { fullName: true, phone: true, email: true } },
      rider: { select: { user: { select: { fullName: true, phone: true } } } },
      pickupPoint: true,
      pickupManager: { select: { user: { select: { fullName: true, phone: true } } } },
      paymentGroup: {
        select: { id: true, total: true, status: true, paymentMethod: true, transferNote: true, transferSubmittedAt: true, _count: { select: { orders: true } } },
      },
    },
  })

  if (!order) return res.status(404).json({ error: 'Order not found.' })

  const isBuyer = order.buyerId === req.user.id
  const isVendor = req.user.vendor && order.vendorId === req.user.vendor.id
  const isRider = req.user.rider && order.riderId === req.user.rider.id
  const isPickupManager = req.user.pickupManager && order.pickupPointId && order.pickupPointId === req.user.pickupManager.pickupPointId
  const isAdmin = req.user.role === 'ADMIN'

  if (!isBuyer && !isVendor && !isRider && !isPickupManager && !isAdmin) {
    return res.status(403).json({ error: 'Access denied.' })
  }

  res.json({ order })
}))

// ─────────────────────────────────────────────────────
// PARAMETERIZED POST ROUTES
// ─────────────────────────────────────────────────────

// POST /api/orders/:id/confirm-receipt — buyer
router.post('/:id/confirm-receipt', authenticate, asyncHandler(async (req, res) => {
  const order = await prisma.order.findUnique({
    where: { id: req.params.id },
    include: {
      buyer: { select: { email: true, fullName: true } },
      vendor: { select: { userId: true, storeName: true, user: { select: { email: true } } } },
    },
  })

  if (!order) return res.status(404).json({ error: 'Order not found.' })
  if (order.buyerId !== req.user.id) return res.status(403).json({ error: 'Only the buyer can confirm receipt.' })
  if (order.status !== 'DELIVERED_BY_RIDER') {
    return res.status(400).json({ error: 'Order has not been marked delivered by the rider yet.' })
  }
  if (order.buyerConfirmedAt) {
    return res.status(400).json({ error: 'You have already confirmed receipt for this order.' })
  }

  const updated = await prisma.order.update({
    where: { id: order.id },
    data: {
      status: 'CONFIRMED_BY_BUYER',
      buyerConfirmedAt: new Date(),
    },
  })

  await releaseEscrow(updated)

  notifyUser(order.buyerId, {
    title: `Order Completed (${order.orderNumber})`,
    message: `Payment released. Thank you for shopping on Buylence!`,
    type: 'ORDER',
    link: `/orders/${order.id}`,
    category: 'orderUpdates',
    skipEmail: true,
  }).catch(() => {})

  if (order.buyer?.email) {
    sendEscrowReleasedEmail(order.buyer.email, {
      recipientName: order.buyer.fullName,
      role: 'buyer',
      order,
    }).catch(() => {})
  }

  // Also notify the vendor that escrow has been released!
  if (order.vendor?.userId) {
    notifyUser(order.vendor.userId, {
      title: `Escrow Released (${order.orderNumber})`,
      message: `Buyer confirmed delivery! ₦${Number(order.subtotal || order.total).toLocaleString()} has been released to your earnings.`,
      type: 'PAYMENT',
      link: '/vendor/earnings',
      category: 'orderUpdates',
      skipEmail: true,
    }).catch(() => {})

    if (order.vendor.user?.email) {
      sendEscrowReleasedEmail(order.vendor.user.email, {
        recipientName: order.vendor.storeName,
        role: 'vendor',
        order,
      }).catch(() => {})
    }
  }

  res.json({ order: updated, message: 'Receipt confirmed. Payment has been released to the vendor.' })
}))

// POST /api/orders/:id/confirm-preparing — vendor
router.post('/:id/confirm-preparing', authenticate, requireRole('VENDOR'), asyncHandler(async (req, res) => {
  const order = await prisma.order.findUnique({ where: { id: req.params.id } })

  if (!order) return res.status(404).json({ error: 'Order not found.' })
  if (order.vendorId !== req.user.vendor.id) return res.status(403).json({ error: 'This is not your order.' })
  if (order.status !== 'PLACED') {
    return res.status(400).json({ error: `Cannot confirm — order is currently ${order.status}.` })
  }
  if (order.paymentMethod !== 'PAY_ON_DELIVERY' && order.paymentStatus === 'PENDING') {
    return res.status(400).json({ error: 'This order has not been paid for yet.' })
  }

  const updated = await prisma.order.update({
    where: { id: order.id },
    data: { status: 'PREPARING' },
  })

  notifyUser(order.buyerId, {
    title: `Order Preparing (${order.orderNumber})`,
    message: `The vendor has started preparing your order.`,
    type: 'ORDER',
    link: `/orders/${order.id}`,
    category: 'orderUpdates',
  }).catch(() => {})

  res.json({ order: updated, message: 'Order confirmed. Start preparing it for pickup.' })
}))

// POST /api/orders/:id/ready-for-pickup — vendor
router.post('/:id/ready-for-pickup', authenticate, requireRole('VENDOR'), asyncHandler(async (req, res) => {
  const order = await prisma.order.findUnique({
    where: { id: req.params.id },
    include: { buyer: { select: { email: true } } },
  })

  if (!order) return res.status(404).json({ error: 'Order not found.' })
  if (order.vendorId !== req.user.vendor.id) return res.status(403).json({ error: 'This is not your order.' })
  if (order.status !== 'PREPARING') {
    return res.status(400).json({ error: `Cannot mark ready — order is currently ${order.status}.` })
  }

  const updated = await prisma.order.update({
    where: { id: order.id },
    data: {
      status: 'READY_FOR_PICKUP',
      readyForPickupAt: new Date(),
    },
  })

  // The pickup code (for the store to hand to the rider) and the delivery code
  // (for the buyer to give the rider or Pickup Manager) are created now
  const codeRecord = await ensureCodes(prisma, order.id)

  const isBulk = order.deliveryType === 'BULK'
  notifyUser(order.buyerId, {
    title: isBulk ? `Order Packed for Bulk Batch (${order.orderNumber})` : `Order Ready for Delivery (${order.orderNumber})`,
    message: isBulk
      ? `Your order is packed for ${order.pickupPointName || order.deliveryHall}${order.pickupSlotLabel ? ` (${order.pickupSlotLabel})` : ''}. Your 6-digit pickup code is ${codeRecord.deliveryCode} (also sent to your email).`
      : `Your order is packed and ready for rider pickup. Your 6-digit delivery code is ${codeRecord.deliveryCode} (also sent to your email).`,
    type: 'ORDER',
    link: `/orders/${order.id}`,
    category: 'orderUpdates',
    skipEmail: true,
  }).catch(() => {})

  // Send the buyer their sleek 6-digit verification code email immediately!
  if (order.buyer?.email && codeRecord?.deliveryCode) {
    sendVerificationCodeEmail(order.buyer.email, {
      orderNumber: order.orderNumber,
      code: codeRecord.deliveryCode,
      deliveryType: order.deliveryType,
      pickupPointName: order.pickupPointName || order.deliveryHall,
      pickupSlotLabel: order.pickupSlotLabel,
      orderId: order.id,
      stage: 'ready',
    }).catch(() => {})
  }

  // Notify riders (for Instant) or Pickup Managers (for Bulk)
  notifyRidersOfPickup(order.id)

  res.json({
    order: updated,
    pickupCode: codeRecord.pickupCode,
    message: isBulk
      ? `Order marked ready for bulk batch dispatch to ${order.pickupPointName || order.deliveryHall}.`
      : `Order is ready! Your vendor pickup code is ${codeRecord.pickupCode} — give it to the rider when they arrive.`,
  })
}))

// POST /api/orders/:id/cancel — buyer or vendor
router.post('/:id/cancel', authenticate, asyncHandler(async (req, res) => {
  const order = await prisma.order.findUnique({
    where: { id: req.params.id },
    include: { items: true },
  })

  if (!order) return res.status(404).json({ error: 'Order not found.' })

  const isBuyer = order.buyerId === req.user.id
  const isVendor = req.user.vendor && order.vendorId === req.user.vendor.id

  if (!isBuyer && !isVendor) return res.status(403).json({ error: 'Access denied.' })

  if (!['PLACED', 'PREPARING'].includes(order.status)) {
    return res.status(400).json({ error: `Order cannot be cancelled at status: ${order.status}.` })
  }

  // An unpaid order that is part of a group is cancelled together with the rest of the group,
  // because the one payment can no longer be completed
  let targets = [order]
  if (order.paymentGroupId && order.paymentStatus === 'PENDING') {
    const siblings = await prisma.order.findMany({
      where: { paymentGroupId: order.paymentGroupId, paymentStatus: 'PENDING', status: 'PLACED' },
      include: { items: true },
    })
    if (siblings.some(s => s.id === order.id)) targets = siblings
  }

  const updated = await prisma.$transaction(async (tx) => {
    let requested = null
    const touched = new Set()

    for (const target of targets) {
      const cancelled = await tx.order.update({
        where: { id: target.id },
        data: {
          status: 'CANCELLED',
          paymentStatus: target.paymentStatus === 'HELD_IN_ESCROW' ? 'REFUNDED' : target.paymentStatus,
        },
      })
      if (target.id === order.id) requested = cancelled

      // Put the stock back on the shelf
      for (const item of target.items) {
        if (item.productUnitId) {
          await tx.productUnit.updateMany({
            where: { id: item.productUnitId },
            data: { stock: { increment: item.quantity } },
          })
          touched.add(item.productId)
        } else {
          await tx.product.updateMany({
            where: { id: item.productId },
            data: { stock: { increment: item.quantity } },
          })
        }
      }
    }
    for (const productId of touched) await syncProductMirror(tx, productId)

    if (order.paymentGroupId && order.paymentStatus === 'PENDING') {
      await tx.paymentGroup.updateMany({
        where: { id: order.paymentGroupId, status: 'PENDING' },
        data: { status: 'CANCELLED' },
      })
    }

    return requested
  })

  notifyUser(order.buyerId, {
    title: targets.length > 1 ? `Orders Cancelled (${targets.length})` : `Order Cancelled (${order.orderNumber})`,
    message: targets.length > 1
      ? 'Your unpaid orders from this checkout were cancelled together.'
      : 'Your order has been cancelled.',
    type: 'ORDER',
    link: `/orders/${order.id}`,
    category: 'orderUpdates',
  }).catch(() => {})

  // Notify vendor if a paid order was cancelled by the buyer
  if (isBuyer && order.paymentStatus !== 'PENDING') {
    prisma.vendor.findUnique({ where: { id: order.vendorId }, select: { userId: true } })
      .then(v => {
        if (v?.userId) {
          return notifyUser(v.userId, {
            title: `Order Cancelled (${order.orderNumber})`,
            message: `The buyer cancelled order ${order.orderNumber}. Stock has been restored automatically.`,
            type: 'ORDER',
            link: '/vendor/delivery',
            category: 'orderUpdates',
          })
        }
      })
      .catch(() => {})
  }

  res.json({
    order: updated,
    message: targets.length > 1 ? 'The unpaid orders from this checkout were cancelled together.' : 'Order cancelled.',
  })
}))

// POST /api/orders/:id/claim — rider
router.post('/:id/claim', authenticate, requireRole('RIDER'), asyncHandler(async (req, res) => {
  await revertExpiredClaims()

  const order = await prisma.order.findUnique({ where: { id: req.params.id } })

  if (!order) return res.status(404).json({ error: 'Order not found.' })
  if (order.status !== 'READY_FOR_PICKUP') {
    return res.status(400).json({ error: 'This order is no longer available in the pool.' })
  }

  const timeoutMinutes = Number(process.env.RIDER_CLAIM_TIMEOUT_MINUTES) || 15
  const claimedAt = new Date()
  const claimExpiresAt = new Date(claimedAt.getTime() + timeoutMinutes * 60 * 1000)

  const updated = await prisma.order.update({
    where: { id: order.id },
    data: {
      status: 'ASSIGNED_TO_RIDER',
      riderId: req.user.rider.id,
      claimedAt,
      claimExpiresAt,
    },
    include: {
      vendor: { select: { storeName: true, hall: true } },
      buyer: { select: { fullName: true, phone: true, hall: true, room: true } },
      items: true,
    },
  })

  res.json({
    order: updated,
    message: `Order claimed. You have ${timeoutMinutes} minutes to pick it up before it returns to the pool. Ask the store for the pickup code.`,
    claimExpiresAt,
  })
}))

// POST /api/orders/:id/picked-up — rider. Needs the store's 6-digit pickup code.
router.post('/:id/picked-up', authenticate, requireRole('RIDER'), asyncHandler(async (req, res) => {
  const order = await prisma.order.findUnique({ where: { id: req.params.id } })

  if (!order) return res.status(404).json({ error: 'Order not found.' })
  if (order.riderId !== req.user.rider.id) return res.status(403).json({ error: 'This is not your delivery.' })
  if (order.status !== 'ASSIGNED_TO_RIDER') {
    return res.status(400).json({ error: `Cannot mark picked up — order is currently ${order.status}.` })
  }

  const check = await checkCode(order.id, 'pickup', req.body?.code)
  if (!check.ok) {
    return res.status(check.status).json({
      error: check.error, locked: !!check.locked, attemptsLeft: check.attemptsLeft ?? null,
    })
  }

  const updated = await prisma.order.update({
    where: { id: order.id },
    data: {
      status: 'PICKED_UP',
      pickedUpAt: new Date(),
    },
    include: {
      buyer: { select: { email: true } },
      code: true,
    },
  })
  await markVerified(order.id, 'pickup')

  notifyUser(order.buyerId, {
    title: `On its way (${order.orderNumber})`,
    message: `Your order was collected from the store.${updated.code?.deliveryCode ? ` Your 6-digit delivery code is ${updated.code.deliveryCode}.` : ''} Give it to the rider only when you have your items.`,
    type: 'ORDER',
    link: `/orders/${order.id}`,
    category: 'orderUpdates',
    skipEmail: true,
  }).catch(() => {})

  if (updated.buyer?.email && updated.code?.deliveryCode) {
    sendVerificationCodeEmail(updated.buyer.email, {
      orderNumber: order.orderNumber,
      code: updated.code.deliveryCode,
      deliveryType: 'INSTANT',
      orderId: order.id,
      stage: 'picked_up',
    }).catch(() => {})
  }

  res.json({ order: updated, message: 'Pickup confirmed. Head to the delivery location and ask the customer for their delivery code.' })
}))

// POST /api/orders/:id/delivered — rider. Needs the buyer's 6-digit delivery code.
router.post('/:id/delivered', authenticate, requireRole('RIDER'), asyncHandler(async (req, res) => {
  const order = await prisma.order.findUnique({ where: { id: req.params.id } })

  if (!order) return res.status(404).json({ error: 'Order not found.' })
  if (order.riderId !== req.user.rider.id) return res.status(403).json({ error: 'This is not your delivery.' })
  if (order.status !== 'PICKED_UP') {
    return res.status(400).json({ error: `Cannot mark delivered — order is currently ${order.status}.` })
  }

  const check = await checkCode(order.id, 'delivery', req.body?.code)
  if (!check.ok) {
    return res.status(check.status).json({
      error: check.error, locked: !!check.locked, attemptsLeft: check.attemptsLeft ?? null,
    })
  }

  const [updated] = await prisma.$transaction([
    prisma.order.update({
      where: { id: order.id },
      data: {
        status: 'DELIVERED_BY_RIDER',
        riderConfirmedAt: new Date(),
      },
    }),
    prisma.rider.update({
      where: { id: req.user.rider.id },
      data: { totalDeliveries: { increment: 1 } },
    }),
  ])
  await markVerified(order.id, 'delivery')

  res.json({
    order: updated,
    message: 'Delivery confirmed with the customer\'s code. Waiting for them to confirm receipt to release payment.',
  })

  notifyUser(order.buyerId, {
    title: `Order Delivered (${order.orderNumber})`,
    message: `Your delivery code was accepted. Please confirm receipt so the store can be paid.`,
    type: 'ORDER',
    link: `/orders/${order.id}`,
    category: 'orderUpdates',
  }).catch(() => {})
}))

module.exports = router