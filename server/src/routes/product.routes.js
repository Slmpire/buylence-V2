const express = require('express')
const router = express.Router()
const authenticate = require('../middleware/auth')
const requireRole = require('../middleware/requireRole')
const asyncHandler = require('express-async-handler')
const prisma = require('../utils/prisma')
const {
  cleanUnits, mirrorFields, syncProductMirror, withDeal, withDealsOnProduct,
} = require('../services/productUnits')

const UNITS_INCLUDE = { where: { isActive: true }, orderBy: { sortOrder: 'asc' } }
const VENDOR_PUBLIC = {
  select: {
    id: true, storeName: true, hall: true, rating: true, verified: true,
    deliveryFee: true, latitude: true, longitude: true,
  },
}

// Compute the effective displayed price of a product (live deal price if active, else first in-stock unit or product.price)
function effectivePriceOf(product) {
  const units = Array.isArray(product.units) ? product.units : []
  if (units.length === 0) return Number(product.price) || 0
  const deal = units.find(u => u.onDeal && u.stock > 0)
  if (deal) return deal.price
  const inStock = units.find(u => u.stock > 0) || units[0]
  return inStock.price
}

// Check if a product has at least one option (or base price) within [minP, maxP]
function matchesPriceRange(product, minP, maxP) {
  const units = Array.isArray(product.units) && product.units.length > 0 ? product.units : null
  const prices = units ? units.map(u => u.price) : [Number(product.price) || 0]
  return prices.some(p => {
    if (minP !== null && p < minP) return false
    if (maxP !== null && p > maxP) return false
    return true
  })
}

// A unit that is on a live deal right now (the final price check happens in code)
function liveDealWhere(now = new Date()) {
  return {
    isActive: true,
    stock: { gt: 0 },
    dealPrice: { not: null },
    OR: [{ dealEndsAt: null }, { dealEndsAt: { gt: now } }],
  }
}

// GET /api/products
// Public — browse all active products with category, hall, search, price range & sort
router.get('/', asyncHandler(async (req, res) => {
  const {
    category, hall, search, vendorId, flashDeal,
    priceMin, priceMax, minPrice, maxPrice,
    sort = 'newest', page = 1, limit = 20,
  } = req.query

  const rawMin = priceMin !== undefined ? priceMin : minPrice
  const rawMax = priceMax !== undefined ? priceMax : maxPrice
  const minP = rawMin !== undefined && rawMin !== '' && !isNaN(Number(rawMin)) ? Number(rawMin) : null
  const maxP = rawMax !== undefined && rawMax !== '' && !isNaN(Number(rawMax)) ? Number(rawMax) : null

  const categories = category
    ? String(category).split(',').map(s => s.trim()).filter(Boolean)
    : []
  const halls = hall
    ? String(hall).split(',').map(s => s.trim()).filter(Boolean)
    : []

  const where = {
    isActive: true,
    ...(categories.length === 1 && { category: categories[0] }),
    ...(categories.length > 1 && { category: { in: categories } }),
    ...(vendorId && { vendorId }),
    ...(flashDeal === 'true' && { units: { some: liveDealWhere() } }),
    ...(halls.length === 1 && { availableHalls: { has: halls[0] } }),
    ...(halls.length > 1 && { availableHalls: { hasSome: halls } }),
    ...(search && {
      OR: [
        { name: { contains: String(search), mode: 'insensitive' } },
        { description: { contains: String(search), mode: 'insensitive' } },
        { category: { contains: String(search), mode: 'insensitive' } },
      ],
    }),
  }

  const pageNum = Math.max(1, Number(page) || 1)
  const perPage = Math.min(100, Math.max(1, Number(limit) || 20))
  const needsInMemoryPrice = minP !== null || maxP !== null || sort === 'price_asc' || sort === 'price_desc'

  if (!needsInMemoryPrice) {
    const skip = (pageNum - 1) * perPage
    const [products, total] = await Promise.all([
      prisma.product.findMany({
        where,
        include: { vendor: VENDOR_PUBLIC, units: UNITS_INCLUDE },
        skip,
        take: perPage,
        orderBy: { createdAt: 'desc' },
      }),
      prisma.product.count({ where }),
    ])

    return res.json({
      products: products.map(p => withDealsOnProduct(p)),
      total,
      page: pageNum,
      pages: Math.max(1, Math.ceil(total / perPage)),
    })
  }

  // Price filtering or price sorting evaluates live deal prices + unit prices accurately
  const candidates = await prisma.product.findMany({
    where,
    include: { vendor: VENDOR_PUBLIC, units: UNITS_INCLUDE },
    orderBy: { createdAt: 'desc' },
    take: 500,
  })

  let list = candidates.map(p => withDealsOnProduct(p))

  if (minP !== null || maxP !== null) {
    list = list.filter(p => matchesPriceRange(p, minP, maxP))
  }

  if (sort === 'price_asc') {
    list.sort((a, b) => effectivePriceOf(a) - effectivePriceOf(b))
  } else if (sort === 'price_desc') {
    list.sort((a, b) => effectivePriceOf(b) - effectivePriceOf(a))
  }

  const total = list.length
  const start = (pageNum - 1) * perPage

  res.json({
    products: list.slice(start, start + perPage),
    total,
    page: pageNum,
    pages: Math.max(1, Math.ceil(total / perPage)),
  })
}))

// GET /api/products/by-category
// Public — Chowdeck-style grouped home page shelves (all active products grouped by category)
router.get('/by-category', asyncHandler(async (req, res) => {
  const perCategory = Math.min(20, Math.max(4, Number(req.query.perCategory) || 10))
  const products = await prisma.product.findMany({
    where: { isActive: true },
    include: { vendor: VENDOR_PUBLIC, units: UNITS_INCLUDE },
    orderBy: { createdAt: 'desc' },
    take: 300,
  })

  const map = new Map()
  for (const raw of products) {
    const p = withDealsOnProduct(raw)
    const cat = p.category || 'Other'
    if (!map.has(cat)) map.set(cat, { category: cat, count: 0, products: [] })
    const entry = map.get(cat)
    entry.count += 1
    if (entry.products.length < perCategory) entry.products.push(p)
  }

  const sections = [...map.values()].sort((a, b) => b.count - a.count)
  res.json({ sections, totalProducts: products.length })
}))

// GET /api/products/mine — vendor's own active products (real prices, deals not applied)
router.get('/mine', authenticate, requireRole('VENDOR'), asyncHandler(async (req, res) => {
  const vendor = await prisma.vendor.findUnique({ where: { userId: req.user.id } })
  if (!vendor) return res.status(404).json({ error: 'Vendor profile not found.' })

  const includeArchived = req.query.includeArchived === 'true'
  const products = await prisma.product.findMany({
    where: {
      vendorId: vendor.id,
      ...(!includeArchived && { isActive: true }),
    },
    include: { units: UNITS_INCLUDE },
    orderBy: { createdAt: 'desc' },
  })

  res.json({ products, total: products.length })
}))

// GET /api/products/deals?category=&search=&sort=ending|discount|price|price_asc|price_desc&priceMin=&priceMax=&page=&limit=
// Public — everything with a live special deal. Must stay above '/:id'.
router.get('/deals', asyncHandler(async (req, res) => {
  const { category, search, sort = 'ending', priceMin, priceMax, minPrice, maxPrice, page = 1, limit = 20 } = req.query
  const now = new Date()

  const rawMin = priceMin !== undefined ? priceMin : minPrice
  const rawMax = priceMax !== undefined ? priceMax : maxPrice
  const minP = rawMin !== undefined && rawMin !== '' && !isNaN(Number(rawMin)) ? Number(rawMin) : null
  const maxP = rawMax !== undefined && rawMax !== '' && !isNaN(Number(rawMax)) ? Number(rawMax) : null

  const candidates = await prisma.product.findMany({
    where: {
      isActive: true,
      ...(search && { name: { contains: String(search), mode: 'insensitive' } }),
      units: { some: liveDealWhere(now) },
    },
    include: { vendor: VENDOR_PUBLIC, units: UNITS_INCLUDE },
    take: 200,
  })

  // The database can't compare dealPrice with price, so double-check here
  const all = candidates
    .map(p => withDealsOnProduct(p, now))
    .filter(p => p.units.some(u => u.onDeal && u.stock > 0))

  // Category chips: how many deals each category has (before filtering by category)
  const counts = {}
  for (const p of all) counts[p.category] = (counts[p.category] || 0) + 1
  const categories = Object.entries(counts)
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)

  let deals = category ? all.filter(p => p.category === category) : all

  if (minP !== null || maxP !== null) {
    deals = deals.filter(p => matchesPriceRange(p, minP, maxP))
  }

  // Biggest saving on any option, and the cheapest deal price
  const discountOf = (p) => Math.max(0, ...p.units
    .filter(u => u.onDeal)
    .map(u => (u.comparePrice ? 1 - u.price / u.comparePrice : 0)))
  const cheapestOf = (p) => Math.min(...p.units.filter(u => u.onDeal).map(u => u.price))
  const endOf = (p) => (p.dealEndsAt ? new Date(p.dealEndsAt).getTime() : Infinity)

  deals = deals.sort((a, b) => {
    if (sort === 'discount') return discountOf(b) - discountOf(a)
    if (sort === 'price' || sort === 'price_asc') return cheapestOf(a) - cheapestOf(b)
    if (sort === 'price_desc') return cheapestOf(b) - cheapestOf(a)
    return endOf(a) - endOf(b) // ending soonest first, deals with no end last
  })

  const per = Number(limit)
  const start = (Number(page) - 1) * per

  res.json({
    products: deals.slice(start, start + per),
    total: deals.length,
    page: Number(page),
    pages: Math.max(1, Math.ceil(deals.length / per)),
    categories,
  })
}))

// GET /api/products/offers?name=Indomie
// Public — every seller of a product with this name (case ignored),
// with what a buyer needs to compare them: options, price, store location, order count.
// Must stay above '/:id'.
router.get('/offers', asyncHandler(async (req, res) => {
  const name = String(req.query.name || '').trim()
  if (!name) return res.status(400).json({ error: 'A product name is required.' })

  const products = await prisma.product.findMany({
    where: { isActive: true, name: { equals: name, mode: 'insensitive' } },
    include: {
      units: UNITS_INCLUDE,
      vendor: {
        select: {
          id: true, storeName: true, hall: true, rating: true, totalReviews: true,
          verified: true, deliveryFee: true, deliveryAreas: true,
          latitude: true, longitude: true,
        },
      },
    },
  })

  // A store without its own coordinates uses the named place it is based at, if that has them
  const hallNames = [...new Set(
    products.filter(p => p.vendor.latitude == null || p.vendor.longitude == null).map(p => p.vendor.hall)
  )]
  const places = hallNames.length > 0
    ? await prisma.location.findMany({ where: { name: { in: hallNames } } })
    : []
  const placeByName = new Map(places.map(l => [l.name.toLowerCase(), l]))

  // How often each product has been ordered (cancelled orders don't count; one order counts once)
  const ids = products.map(p => p.id)
  const idSet = new Set(ids)
  const orderCounts = new Map()
  if (ids.length > 0) {
    const orders = await prisma.order.findMany({
      where: { status: { not: 'CANCELLED' }, items: { some: { productId: { in: ids } } } },
      select: { items: { select: { productId: true } } },
    })
    for (const order of orders) {
      const seen = new Set(order.items.map(i => i.productId))
      for (const productId of seen) {
        if (idSet.has(productId)) orderCounts.set(productId, (orderCounts.get(productId) || 0) + 1)
      }
    }
  }

  const offers = products
    .map(p => {
      const v = p.vendor
      const missing = v.latitude == null || v.longitude == null
      const place = missing ? placeByName.get((v.hall || '').toLowerCase()) : null
      const withDeals = withDealsOnProduct(p)
      // Fallback unit representation for legacy/seeded products without ProductUnit rows
      const normalizedUnits = withDeals.units.length > 0
        ? withDeals.units
        : [{
            id: null,
            label: String(p.unit || 'Piece').replace(/^per\s+/i, '').trim() || 'Piece',
            price: p.price,
            comparePrice: p.comparePrice ?? null,
            stock: p.stock ?? 0,
            onDeal: false,
          }]
      return {
        ...withDeals,
        units: normalizedUnits,
        orderCount: orderCounts.get(p.id) || 0,
        vendor: {
          ...v,
          latitude: missing ? (place?.latitude ?? null) : v.latitude,
          longitude: missing ? (place?.longitude ?? null) : v.longitude,
        },
      }
    })

  res.json({ name, offers })
}))

// GET /api/products/:id/edit
// Vendor only — your own product with the REAL prices (no deal applied), for the edit screen
router.get('/:id/edit', authenticate, requireRole('VENDOR'), asyncHandler(async (req, res) => {
  const product = await prisma.product.findUnique({
    where: { id: req.params.id },
    include: { units: UNITS_INCLUDE },
  })
  if (!product) return res.status(404).json({ error: 'Product not found.' })
  if (product.vendorId !== req.user.vendor.id) return res.status(403).json({ error: 'This is not your product.' })
  res.json({ product })
}))

// GET /api/products/:id
// Public — single product detail
router.get('/:id', asyncHandler(async (req, res) => {
  const product = await prisma.product.findUnique({
    where: { id: req.params.id },
    include: { vendor: VENDOR_PUBLIC, units: UNITS_INCLUDE },
  })
  if (!product) return res.status(404).json({ error: 'Product not found.' })
  res.json({ product: withDealsOnProduct(product) })
}))

function sanitizeImages(images) {
  if (!Array.isArray(images)) return undefined
  return images
    .filter(v => typeof v === 'string')
    .map(v => v.trim())
    .filter(v => v && (/^https?:\/\//i.test(v) || /^data:image\/(jpeg|jpg|png|webp);base64,/i.test(v)))
    .filter(v => v.length < 900000)
    .slice(0, 4)
}

// POST /api/products
// Vendor only — create a new product with its ways of buying (units)
router.post('/', authenticate, requireRole('VENDOR'), asyncHandler(async (req, res) => {
  const { name, description, category, sku, images, availableHalls, flashDeal } = req.body

  if (!name || !String(name).trim() || !category) {
    return res.status(400).json({ error: 'A product name and category are required.' })
  }

  // Older screens still send a single price/stock/unit: treat that as one option
  let unitInput = req.body.units
  if (!Array.isArray(unitInput) && req.body.price) {
    unitInput = [{
      label: String(req.body.unit || 'Piece').replace(/^per\s+/i, '').trim() || 'Piece',
      price: req.body.price,
      comparePrice: req.body.comparePrice,
      stock: req.body.stock,
    }]
  }

  const { units, error } = cleanUnits(unitInput)
  if (error) return res.status(400).json({ error })

  const cleanImages = sanitizeImages(images) || []

  const product = await prisma.product.create({
    data: {
      vendorId: req.user.vendor.id,
      name: String(name).trim(),
      description,
      category,
      sku,
      images: cleanImages,
      availableHalls: availableHalls || [],
      flashDeal: flashDeal || false,
      ...mirrorFields(units),
      units: {
        create: units.map(({ id, ...unit }) => unit),
      },
    },
    include: { units: { orderBy: { sortOrder: 'asc' } } },
  })

  res.status(201).json({ product })
}))

// PATCH /api/products/:id
// Vendor only — update own product (and its options and deals)
router.patch('/:id', authenticate, requireRole('VENDOR'), asyncHandler(async (req, res) => {
  const existing = await prisma.product.findUnique({
    where: { id: req.params.id },
    include: { units: true },
  })
  if (!existing) return res.status(404).json({ error: 'Product not found.' })
  if (existing.vendorId !== req.user.vendor.id) return res.status(403).json({ error: 'This is not your product.' })

  const { name, description, category, sku, images, availableHalls, flashDeal, isActive } = req.body

  // Work out the new set of options, if the seller sent any
  let units = null
  if (Array.isArray(req.body.units)) {
    const result = cleanUnits(req.body.units)
    if (result.error) return res.status(400).json({ error: result.error })
    units = result.units

    const ownIds = new Set(existing.units.map(u => u.id))
    if (units.some(u => u.id && !ownIds.has(u.id))) {
      return res.status(400).json({ error: 'One of those options does not belong to this product.' })
    }
  } else if (['price', 'comparePrice', 'stock', 'unit'].some(k => req.body[k] !== undefined)) {
    // Older screens: change the first live option instead
    const first = existing.units.filter(u => u.isActive).sort((a, b) => a.sortOrder - b.sortOrder)[0]
    if (first) {
      const result = cleanUnits([{
        id: first.id,
        label: req.body.unit !== undefined
          ? String(req.body.unit).replace(/^per\s+/i, '').trim() || first.label
          : first.label,
        price: req.body.price !== undefined ? req.body.price : first.price,
        comparePrice: req.body.comparePrice !== undefined ? req.body.comparePrice : first.comparePrice,
        stock: req.body.stock !== undefined ? req.body.stock : first.stock,
        dealPrice: first.dealPrice,
        dealEndsAt: first.dealEndsAt,
      }])
      if (result.error) return res.status(400).json({ error: result.error })
      const others = existing.units
        .filter(u => u.isActive && u.id !== first.id)
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((u, i) => ({ ...u, sortOrder: i + 1 }))
      units = [...result.units, ...others]
    }
  }

  await prisma.$transaction(async (tx) => {
    await tx.product.update({
      where: { id: req.params.id },
      data: {
        ...(name && { name: String(name).trim() }),
        ...(description !== undefined && { description }),
        ...(category && { category }),
        ...(sku !== undefined && { sku }),
        ...(images !== undefined && { images: sanitizeImages(images) || [] }),
        ...(availableHalls && { availableHalls }),
        ...(flashDeal !== undefined && { flashDeal }),
        ...(isActive !== undefined && { isActive }),
      },
    })

    if (units) {
      const incomingIds = new Set(units.filter(u => u.id).map(u => u.id))

      // Options the seller removed are hidden, not deleted, so old orders and carts still make sense
      const removed = existing.units.filter(u => u.isActive && !incomingIds.has(u.id))
      if (removed.length > 0) {
        await tx.productUnit.updateMany({
          where: { id: { in: removed.map(u => u.id) } },
          data: { isActive: false },
        })
      }

      for (const u of units) {
        const data = {
          label: u.label,
          price: u.price,
          comparePrice: u.comparePrice,
          stock: u.stock,
          dealPrice: u.dealPrice,
          dealEndsAt: u.dealEndsAt,
          sortOrder: u.sortOrder,
          isActive: true,
        }
        if (u.id) {
          await tx.productUnit.update({ where: { id: u.id }, data })
        } else {
          await tx.productUnit.create({ data: { ...data, productId: req.params.id } })
        }
      }

      await syncProductMirror(tx, req.params.id)
    }
  })

  const product = await prisma.product.findUnique({
    where: { id: req.params.id },
    include: { units: UNITS_INCLUDE },
  })

  res.json({ product })
}))

// DELETE /api/products/:id
// Vendor only — soft delete (sets isActive false, keeps order history intact)
router.delete('/:id', authenticate, requireRole('VENDOR'), asyncHandler(async (req, res) => {
  const existing = await prisma.product.findUnique({ where: { id: req.params.id } })
  if (!existing) return res.status(404).json({ error: 'Product not found.' })
  if (existing.vendorId !== req.user.vendor.id) return res.status(403).json({ error: 'This is not your product.' })

  await prisma.product.update({
    where: { id: req.params.id },
    data: { isActive: false },
  })

  res.json({ message: 'Product removed from your store.' })
}))

module.exports = router