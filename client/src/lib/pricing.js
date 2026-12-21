// Consistent product pricing & unit display helpers used across every card, modal, cart and order screen.

export function cleanUnitName(raw) {
  const text = String(raw || '').replace(/^per\s+/i, '').trim()
  return text || 'piece'
}

export function getShownUnit(product) {
  const units = Array.isArray(product?.units) && product.units.length > 0 ? product.units : null
  if (!units) return null
  const dealUnit = units
    .filter(u => u.onDeal && u.stock > 0 && u.comparePrice)
    .sort((a, b) => (1 - b.price / b.comparePrice) - (1 - a.price / a.comparePrice))[0]
  if (dealUnit) return dealUnit
  return units.find(u => u.stock > 0) || units[0]
}

export function getEffectivePrice(product) {
  if (!product) return 0
  const shown = getShownUnit(product)
  return Number(shown ? shown.price : product.price) || 0
}

export function getUnitLabel(product, explicitUnit = null) {
  if (explicitUnit?.label) return cleanUnitName(explicitUnit.label)
  const shown = getShownUnit(product)
  if (shown?.label) return cleanUnitName(shown.label)
  if (product?.unitLabel) return cleanUnitName(product.unitLabel)
  if (product?.unit) return cleanUnitName(product.unit)
  return 'piece'
}

export function formatPricePerUnit(price, unitLabel) {
  const amount = `₦${Number(price || 0).toLocaleString()}`
  const unit = cleanUnitName(unitLabel)
  return `${amount} / ${unit.toLowerCase()}`
}

export function matchesPriceFilter(product, minPrice, maxPrice) {
  const min = minPrice !== '' && minPrice !== null && minPrice !== undefined && !isNaN(Number(minPrice))
    ? Number(minPrice)
    : null
  const max = maxPrice !== '' && maxPrice !== null && maxPrice !== undefined && !isNaN(Number(maxPrice))
    ? Number(maxPrice)
    : null
  if (min === null && max === null) return true

  const units = Array.isArray(product?.units) && product.units.length > 0 ? product.units : null
  const prices = units ? units.map(u => Number(u.price) || 0) : [Number(product?.price) || 0]
  return prices.some(p => {
    if (min !== null && p < min) return false
    if (max !== null && p > max) return false
    return true
  })
}
