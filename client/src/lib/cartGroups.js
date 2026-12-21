import {
  resolveLocationMeta,
  calculateInstantFee,
  calculateBulkFee,
  calculateServiceFee,
} from './deliveryPricing'

// Splits cart lines into one group per store, and works out dynamic delivery + service fees.
export function groupByStore(items, options = {}) {
  const {
    deliveryType = 'INSTANT',
    buyerLocation = null,
    pickupPoint = null,
    locations = [],
  } = options

  const map = new Map()

  for (const item of items) {
    const key = item.vendorId || item.vendor?.id || 'unknown'

    if (!map.has(key)) {
      map.set(key, {
        vendorId: key,
        storeName: item.vendor?.storeName || 'Store',
        vendorHall: item.vendor?.hall || 'OAU Campus',
        vendorLat: item.vendor?.latitude ?? null,
        vendorLng: item.vendor?.longitude ?? null,
        vendorBaseFee: typeof item.vendor?.deliveryFee === 'number' ? item.vendor.deliveryFee : 200,
        items: [],
        subtotal: 0,
      })
    }

    const group = map.get(key)
    group.items.push(item)
    group.subtotal += item.price * item.qty

    if (typeof item.vendor?.deliveryFee === 'number') {
      group.vendorBaseFee = item.vendor.deliveryFee
    }
    if (group.storeName === 'Store' && item.vendor?.storeName) {
      group.storeName = item.vendor.storeName
    }
  }

  const isBulk = deliveryType === 'BULK'
  const buyerMeta = buyerLocation
    ? resolveLocationMeta(buyerLocation.name, buyerLocation.latitude, buyerLocation.longitude, locations)
    : resolveLocationMeta('OAU Campus', null, null, locations)

  const groups = [...map.values()].map((g, idx) => {
    let deliveryFee
    let distanceKm = null

    if (isBulk) {
      const calc = calculateBulkFee({ pickupPoint, stopIndex: idx })
      deliveryFee = calc.deliveryFee
    } else {
      const vendorMeta = resolveLocationMeta(g.vendorHall, g.vendorLat, g.vendorLng, locations)
      const calc = calculateInstantFee({
        vendorMeta,
        buyerMeta,
        vendorBaseFee: g.vendorBaseFee,
        stopIndex: idx,
      })
      deliveryFee = calc.deliveryFee
      distanceKm = calc.distanceKm
    }

    const serviceFee = calculateServiceFee(g.subtotal, isBulk ? 'BULK' : 'INSTANT')
    return {
      ...g,
      deliveryFee,
      serviceFee,
      distanceKm,
      total: g.subtotal + deliveryFee + serviceFee,
    }
  })

  const subtotal = groups.reduce((sum, g) => sum + g.subtotal, 0)
  const delivery = groups.reduce((sum, g) => sum + g.deliveryFee, 0)
  const serviceFee = groups.reduce((sum, g) => sum + g.serviceFee, 0)

  return { groups, subtotal, delivery, serviceFee, total: subtotal + delivery + serviceFee }
}
