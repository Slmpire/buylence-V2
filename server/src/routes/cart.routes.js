const express = require('express')
const router = express.Router()
const asyncHandler = require('express-async-handler')
const prisma = require('../utils/prisma')
const { withDeal } = require('../services/productUnits')

function fallbackUnitLabel(product) {
  const raw = String(product.unit || '').replace(/^per\s+/i, '').trim()
  return raw || 'Piece'
}

// POST /api/cart/refresh
// Public — takes the lines in someone's cart and returns what each one costs right now
// (deal prices included) and whether it is still on sale.
// body: { items: [{ key, id, unitId, unitLabel }] }
router.post('/refresh', asyncHandler(async (req, res) => {
  const lines = Array.isArray(req.body?.items) ? req.body.items.slice(0, 50) : []
  const ids = [...new Set(lines.map(l => l?.id).filter(Boolean))]

  const products = ids.length === 0 ? [] : await prisma.product.findMany({
    where: { id: { in: ids } },
    include: {
      units: { where: { isActive: true }, orderBy: { sortOrder: 'asc' } },
      vendor: { select: { id: true, storeName: true, hall: true, latitude: true, longitude: true, deliveryFee: true } },
    },
  })
  const byId = new Map(products.map(p => [p.id, p]))

  const results = lines.map(line => {
    const product = byId.get(line.id)
    if (!product || !product.isActive) return { key: line.key, status: 'unavailable' }

    // If the product has active ProductUnit rows, match by unitId -> unitLabel -> first in-stock unit
    if (product.units && product.units.length > 0) {
      let raw = line.unitId ? product.units.find(u => u.id === line.unitId) : null
      if (!raw && line.unitLabel) {
        const targetLabel = String(line.unitLabel).trim().toLowerCase()
        raw = product.units.find(u => u.label.trim().toLowerCase() === targetLabel) || null
      }
      if (!raw) {
        raw = product.units.find(u => u.stock > 0) || product.units[0]
      }

      const unit = withDeal(raw)
      return {
        key: line.key,
        status: 'ok',
        unitId: unit.id,
        unitLabel: unit.label,
        price: unit.price,
        comparePrice: unit.comparePrice,
        stock: unit.stock,
        onDeal: unit.onDeal,
        dealEndsAt: unit.onDeal ? unit.dealEndsAt : null,
        deliveryFee: product.vendor?.deliveryFee ?? null,
        vendor: product.vendor || null,
      }
    }

    // Legacy / seeded product without ProductUnit rows: use product's own live fields
    // instead of falsely marking an active product as "No longer available"
    return {
      key: line.key,
      status: 'ok',
      unitId: null,
      unitLabel: fallbackUnitLabel(product),
      price: product.price,
      comparePrice: product.comparePrice ?? null,
      stock: typeof product.stock === 'number' ? product.stock : 0,
      onDeal: false,
      dealEndsAt: null,
      deliveryFee: product.vendor?.deliveryFee ?? null,
      vendor: product.vendor || null,
    }
  })

  res.json({ results })
}))

module.exports = router
