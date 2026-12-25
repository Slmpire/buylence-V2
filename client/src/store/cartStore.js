import { create } from 'zustand'
import api from '../lib/axios'
import { getUnitLabel } from '../lib/pricing'

const CART_PREFIX = 'buylence-cart:'
const SAVED_PREFIX = 'buylence-saved:'
const BUYNOW_KEY = 'buylence-buynow'
const cartKeyFor = (userId) => CART_PREFIX + (userId || 'guest')
const savedKeyFor = (userId) => SAVED_PREFIX + (userId || 'guest')

// One cart line = one product in one option (e.g. Indomie / Carton)
const lineKey = (i) => i.key || (i.unitId ? `${i.id}:${i.unitId}` : i.id)

function normalize(items) {
  return items.map(i => ({ ...i, key: lineKey(i) }))
}

function load(key) {
  try {
    const v = JSON.parse(localStorage.getItem(key))
    return Array.isArray(v) ? normalize(v) : []
  } catch {
    return []
  }
}

function save(key, items) {
  try {
    localStorage.setItem(key, JSON.stringify(items))
  } catch {}
}

function loadBuyNow() {
  try {
    const raw = JSON.parse(localStorage.getItem(BUYNOW_KEY) || sessionStorage.getItem(BUYNOW_KEY))
    return raw && raw.id ? raw : null
  } catch {
    return null
  }
}

function saveBuyNow(item) {
  try {
    if (item) localStorage.setItem(BUYNOW_KEY, JSON.stringify(item))
    else {
      localStorage.removeItem(BUYNOW_KEY)
      sessionStorage.removeItem(BUYNOW_KEY)
    }
  } catch {}
}

// Combine two lists, adding up quantities for the same line
function mergeItems(base, extra) {
  const map = new Map(base.map((i) => [lineKey(i), { ...i }]))
  for (const it of extra) {
    const k = lineKey(it)
    if (map.has(k)) map.get(k).qty += it.qty
    else map.set(k, { ...it, key: k })
  }
  return [...map.values()]
}

function initialOwner() {
  try {
    return JSON.parse(localStorage.getItem('buylence-auth'))?.state?.user?.id ?? null
  } catch {
    return null
  }
}

const startOwner = initialOwner()

;(function migrateLegacyCart() {
  try {
    const raw = localStorage.getItem('buylence-cart')
    if (!raw) return
    const legacy = JSON.parse(raw)?.state?.items
    if (Array.isArray(legacy) && legacy.length) {
      const key = cartKeyFor(startOwner)
      save(key, mergeItems(load(key), normalize(legacy)))
    }
    localStorage.removeItem('buylence-cart')
  } catch {}
})()

function buildCartItem(product, count, unit) {
  const chosen = unit || (Array.isArray(product.units) ? (product.units.find(u => u.stock > 0) || product.units[0]) : null) || null
  const key = chosen?.id ? `${product.id}:${chosen.id}` : product.id
  const unitLabel = getUnitLabel(product, chosen)

  return {
    key,
    id: product.id,
    unitId: chosen?.id || null,
    unitLabel,
    name: product.name,
    price: chosen ? chosen.price : product.price,
    comparePrice: chosen ? chosen.comparePrice : product.comparePrice,
    stock: chosen ? chosen.stock : product.stock,
    images: product.images,
    img: product.img,
    unit: product.unit,
    vendorId: product.vendorId || product.vendor?.id || null,
    vendor: product.vendor,
    description: product.description,
    availableHalls: product.availableHalls,
    category: product.category,
    qty: count,
    unavailable: false,
  }
}

const useCartStore = create((set, get) => ({
  items: load(cartKeyFor(startOwner)),
  saved: load(savedKeyFor(startOwner)),
  buyNowItem: loadBuyNow(),
  ownerId: startOwner,

  switchOwner: (userId) => {
    const prev = get().ownerId
    if (prev === userId) return

    let items = load(cartKeyFor(userId))
    let saved = load(savedKeyFor(userId))

    if (userId && prev === null) {
      const guestItems = load(cartKeyFor(null))
      const guestSaved = load(savedKeyFor(null))
      if (guestItems.length) {
        items = mergeItems(items, guestItems)
        try { localStorage.removeItem(cartKeyFor(null)) } catch {}
      }
      if (guestSaved.length) {
        saved = mergeItems(saved, guestSaved)
        try { localStorage.removeItem(savedKeyFor(null)) } catch {}
      }
    }

    set({ ownerId: userId, items, saved })
  },

  addItem: (product, count = 1, unit = null) => {
    const item = buildCartItem(product, count, unit)
    const existing = get().items.find((i) => lineKey(i) === item.key)
    if (existing) {
      set({
        items: get().items.map((i) =>
          lineKey(i) === item.key
            ? {
                ...i,
                qty: i.qty + count,
                price: item.price,
                stock: item.stock,
                unitLabel: item.unitLabel,
                unavailable: false,
              }
            : i
        ),
      })
      return
    }
    set({ items: [...get().items, item] })
  },

  // Buy Now: ensures the item is ALSO saved in the user's cart so clicking "+ Browse More"
  // or returning to add extra products NEVER loses previously chosen items!
  setBuyNowItem: (product, count = 1, unit = null) => {
    const item = buildCartItem(product, count, unit)
    const existing = get().items.find((i) => lineKey(i) === item.key)
    const nextItems = existing
      ? get().items.map((i) =>
          lineKey(i) === item.key
            ? {
                ...i,
                qty: Math.max(i.qty, count),
                price: item.price,
                stock: item.stock,
                unitLabel: item.unitLabel,
                unavailable: false,
              }
            : i
        )
      : [...get().items, item]

    saveBuyNow(item)
    set({ buyNowItem: item, items: nextItems })
    return item
  },

  updateBuyNowQty: (qty) => {
    const current = get().buyNowItem
    if (!current) return
    const nextQty = Math.max(1, qty)
    const next = { ...current, qty: nextQty }
    saveBuyNow(next)
    set({ buyNowItem: next })
  },

  clearBuyNow: () => {
    saveBuyNow(null)
    set({ buyNowItem: null })
  },

  removeItem: (key) => set({ items: get().items.filter((i) => lineKey(i) !== key) }),

  updateQty: (key, qty) => {
    if (qty < 1) return get().removeItem(key)
    set({
      items: get().items.map((i) =>
        lineKey(i) === key ? { ...i, qty, priceWas: undefined } : i
      ),
    })
  },

  saveForLater: (key) => {
    const item = get().items.find((i) => lineKey(i) === key)
    if (!item) return
    set({
      items: get().items.filter((i) => lineKey(i) !== key),
      saved: mergeItems(get().saved, [item]),
    })
  },

  moveToCart: (key) => {
    const item = get().saved.find((i) => lineKey(i) === key)
    if (!item) return
    set({
      saved: get().saved.filter((i) => lineKey(i) !== key),
      items: mergeItems(get().items, [{ ...item, unavailable: false }]),
    })
    get().refreshCart()
  },

  removeSaved: (key) => set({ saved: get().saved.filter((i) => lineKey(i) !== key) }),

  clearCart: () => set({ items: [] }),

  // Ask the server for today's price, stock and availability of cart lines (and buyNowItem if present)
  refreshCart: async () => {
    const current = get().items
    const buyNow = get().buyNowItem
    const allLines = [...current, ...(buyNow ? [buyNow] : [])]
    if (allLines.length === 0) return

    try {
      const res = await api.post(
        '/cart/refresh',
        {
          items: allLines.map((i) => ({
            key: lineKey(i),
            id: i.id,
            unitId: i.unitId || null,
            unitLabel: i.unitLabel || null,
          })),
        },
        { silent: true }
      )
      const byKey = new Map((res.data.results || []).map((r) => [r.key, r]))

      const applyRefresh = (i) => {
        const r = byKey.get(lineKey(i))
        if (!r) return i
        if (r.status !== 'ok') return { ...i, unavailable: true }

        const priceChanged = typeof i.price === 'number' && r.price !== i.price
        const nextUnitId = r.unitId || null
        return {
          ...i,
          unavailable: false,
          unitId: nextUnitId,
          unitLabel: r.unitLabel || i.unitLabel || 'piece',
          price: r.price,
          comparePrice: r.comparePrice,
          stock: r.stock,
          priceWas: priceChanged ? i.price : i.priceWas,
          vendor: r.vendor
            ? { ...(i.vendor || {}), ...r.vendor }
            : (i.vendor && r.deliveryFee !== null ? { ...i.vendor, deliveryFee: r.deliveryFee } : i.vendor),
          key: nextUnitId ? `${i.id}:${nextUnitId}` : i.id,
        }
      }

      const nextItems = mergeItems([], get().items.map(applyRefresh))
      const nextBuyNow = get().buyNowItem ? applyRefresh(get().buyNowItem) : null
      saveBuyNow(nextBuyNow)
      set({ items: nextItems, buyNowItem: nextBuyNow })
    } catch {
      // Offline or server unreachable: keep showing existing cart items
    }
  },
}))

useCartStore.subscribe((state) => {
  save(cartKeyFor(state.ownerId), state.items)
  save(savedKeyFor(state.ownerId), state.saved)
})

export default useCartStore
