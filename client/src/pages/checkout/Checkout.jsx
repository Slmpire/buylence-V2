import { useState, useEffect, useMemo } from 'react'
import { useNavigate, Link, Navigate, useSearchParams } from 'react-router-dom'
import {
  ShoppingCart, User, ShieldCheck, AlertCircle, ArrowLeft, Clock,
  Plus, Minus, Trash2, Bookmark, Store, MapPin, Zap, Package,
  Crosshair, Building2, CreditCard, CheckCircle2, Mail,
} from 'lucide-react'
import useCartStore from '../../store/cartStore'
import useAuthStore from '../../store/authStore'
import useDeliveryLocation from '../../store/deliveryLocationStore'
import useLocations from '../../hooks/useLocations'
import { groupByStore } from '../../lib/cartGroups'
import { getUnitLabel } from '../../lib/pricing'
import {
  DEFAULT_PICKUP_POINTS, getBulkSlots, rankPickupPoints, formatCutoffCountdown,
} from '../../lib/deliveryPricing'
import { formatDistance, getVerifiedCurrentLocation } from '../../lib/geo'
import { useIsMobile } from '../../hooks/useWindowSize'
import api from '../../lib/axios'
import { toast } from '../../store/toastStore'
import LocationPicker from '../../components/common/LocationPicker'
import InteractiveMap from '../../components/common/InteractiveMap'

const PAYMENT_WINDOW_MINUTES = 30

const PAYMENT_OPTIONS = [
  {
    id: 'PAYSTACK',
    label: 'Pay with Paystack',
    desc: 'Card, bank transfer or USSD. Instant automatic verification & escrow protection.',
    badge: 'INSTANT',
    Icon: CreditCard,
  },
  {
    id: 'BANK_TRANSFER',
    label: 'Direct Bank Transfer (Free Escrow)',
    desc: 'Zero gateway fees. Transfer to Buylence Escrow account and confirm with your order reference.',
    badge: 'FREE · NO GATEWAY FEE',
    Icon: Building2,
  },
]

const METHOD_LABEL = {
  PAYSTACK: 'Paystack (Card / Transfer / USSD)',
  BANK_TRANSFER: 'Direct Bank Transfer (Free Escrow)',
  OPAY: 'OPay',
}

function problemOf(item) {
  if (item.unavailable) return 'No longer available'
  if (typeof item.stock === 'number') {
    if (item.stock <= 0) return 'Out of stock'
    if (item.qty > item.stock) return `Only ${item.stock} left`
  }
  return null
}

function Section({ number, title, children }) {
  return (
    <div style={{
      backgroundColor: 'white',
      border: '1px solid rgba(0,0,0,0.07)',
      borderRadius: 12, padding: '18px 18px 20px',
      marginBottom: 14,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
        <div style={{
          width: 24, height: 24, borderRadius: '50%',
          backgroundColor: '#BE6B1A',
          display: 'flex', alignItems: 'center',
          justifyContent: 'center', color: 'white',
          fontSize: 11, fontWeight: 800, flexShrink: 0,
        }}>
          {number}
        </div>
        <h2 style={{ fontSize: 12, fontWeight: 800, letterSpacing: '0.1em', margin: 0, color: '#1D1D1D' }}>
          {title}
        </h2>
      </div>
      {children}
    </div>
  )
}

function ReviewCard({ title, onEdit, children }) {
  return (
    <div style={{
      backgroundColor: 'white',
      border: '1px solid rgba(0,0,0,0.07)',
      borderRadius: 12, padding: '16px 18px',
      marginBottom: 10,
    }}>
      <div style={{
        display: 'flex', justifyContent: 'space-between',
        alignItems: 'center', marginBottom: 12,
      }}>
        <h3 style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.1em', margin: 0, color: '#9C9488' }}>
          {title}
        </h3>
        <button
          type="button"
          onClick={onEdit}
          style={{
            background: 'none', border: 'none',
            fontSize: 11, color: '#BE6B1A',
            fontWeight: 700, cursor: 'pointer',
            letterSpacing: '0.06em', padding: 0,
            fontFamily: 'Inter, sans-serif',
          }}
        >
          EDIT
        </button>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
        {children}
      </div>
    </div>
  )
}

function ReviewRow({ label, value }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16 }}>
      <span style={{ fontSize: 12, color: '#9C9488', flexShrink: 0 }}>{label}</span>
      <span style={{ fontSize: 12, fontWeight: 600, color: '#1D1D1D', textAlign: 'right' }}>{value}</span>
    </div>
  )
}

function ItemsCard({ groups, isBuyNow, onQty, onRemove, onSave }) {
  const count = groups.reduce((n, g) => n + g.items.length, 0)

  const round = {
    width: 26, height: 26, borderRadius: '50%',
    border: '1.5px solid #E4DDD3', backgroundColor: 'white',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    color: '#1D1D1D', padding: 0,
  }
  const linkBtn = {
    background: 'none', border: 'none', padding: 0,
    fontSize: 11, fontWeight: 700, color: '#BE6B1A',
    cursor: 'pointer', fontFamily: 'Inter, sans-serif',
    display: 'inline-flex', alignItems: 'center', gap: 4,
  }

  return (
    <div style={{
      backgroundColor: 'white',
      border: '1px solid rgba(0,0,0,0.07)',
      borderRadius: 12, padding: '16px 18px',
      marginBottom: 10,
    }}>
      <div style={{
        display: 'flex', justifyContent: 'space-between',
        alignItems: 'center', marginBottom: 12,
      }}>
        <h3 style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.1em', margin: 0, color: '#9C9488' }}>
          {isBuyNow ? 'BUY NOW ITEM' : `YOUR ITEMS (${count})`}
        </h3>
        <Link to="/marketplace" style={{ ...linkBtn, textDecoration: 'none' }}>
          + BROWSE MORE
        </Link>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        {groups.map(group => (
          <div key={group.vendorId}>
            <div style={{
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
              backgroundColor: '#F7F4EF', borderRadius: 8, padding: '7px 10px', marginBottom: 12,
            }}>
              <span style={{
                display: 'inline-flex', alignItems: 'center', gap: 6,
                fontSize: 12, fontWeight: 800, color: '#1D1D1D',
              }}>
                <Store size={12} color="#BE6B1A" /> {group.storeName}
              </span>
              <span style={{ fontSize: 11, color: '#7F766B', fontWeight: 600 }}>
                Delivery ₦{group.deliveryFee.toLocaleString()}
              </span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {group.items.map(item => {
                const problem = problemOf(item)
                const atMax = typeof item.stock === 'number' && item.qty >= item.stock
                const unitName = getUnitLabel(item)

                return (
                  <div key={item.key} style={{
                    display: 'flex', alignItems: 'center', gap: 12,
                    paddingBottom: 14, borderBottom: '1px solid rgba(0,0,0,0.05)',
                  }}>
                    <div style={{
                      width: 48, height: 48, borderRadius: 8, overflow: 'hidden',
                      backgroundColor: '#F0EDE8', flexShrink: 0,
                    }}>
                      {(item.img || item.images?.[0]) && (
                        <img
                          src={item.img || item.images[0]}
                          alt={item.name}
                          referrerPolicy="no-referrer"
                          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        />
                      )}
                    </div>

                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p style={{ fontSize: 13, fontWeight: 700, margin: '0 0 2px', color: '#1D1D1D' }}>
                        {item.name}
                      </p>
                      <p style={{ fontSize: 11, color: '#7F766B', margin: '0 0 6px', fontWeight: 600 }}>
                        ₦{item.price.toLocaleString()} / {unitName.toLowerCase()} · Qty {item.qty}
                        {item.priceWas && item.priceWas !== item.price && (
                          <span style={{ color: item.price < item.priceWas ? '#16A34A' : '#B45309', fontWeight: 700 }}>
                            {' '}· was ₦{item.priceWas.toLocaleString()}
                          </span>
                        )}
                      </p>
                      {problem && (
                        <p style={{ fontSize: 11, fontWeight: 800, color: '#DC2626', margin: '0 0 6px' }}>
                          {problem}
                        </p>
                      )}
                      {!isBuyNow && (
                        <button type="button" onClick={() => onSave(item.key)} style={linkBtn}>
                          <Bookmark size={11} /> Save for later
                        </button>
                      )}
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 8 }}>
                      <p style={{ fontSize: 13.5, fontWeight: 800, margin: 0, color: '#1D1D1D' }}>
                        ₦{(item.price * item.qty).toLocaleString()}
                      </p>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <button
                          type="button"
                          onClick={() => onQty(item.key, item.qty - 1)}
                          aria-label="Decrease quantity"
                          style={{ ...round, cursor: 'pointer' }}
                        >
                          <Minus size={11} />
                        </button>
                        <span style={{ fontSize: 13, fontWeight: 700, minWidth: 16, textAlign: 'center' }}>
                          {item.qty}
                        </span>
                        <button
                          type="button"
                          onClick={() => !atMax && onQty(item.key, item.qty + 1)}
                          disabled={atMax}
                          aria-label="Increase quantity"
                          style={{ ...round, cursor: atMax ? 'not-allowed' : 'pointer', opacity: atMax ? 0.4 : 1 }}
                        >
                          <Plus size={11} />
                        </button>
                        {!isBuyNow && (
                          <button
                            type="button"
                            onClick={() => onRemove(item.key)}
                            aria-label={`Remove ${item.name}`}
                            style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#9C9488', display: 'flex', padding: 2 }}
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

export default function Checkout() {
  const [searchParams] = useSearchParams()
  const isBuyNow = searchParams.get('mode') === 'buynow'

  const {
    items: cartItems, buyNowItem,
    updateQty, updateBuyNowQty, removeItem, saveForLater, refreshCart,
  } = useCartStore()
  const { user } = useAuthStore()
  const { locations } = useLocations()
  const savedLocation = useDeliveryLocation(s => s.location)
  const setDeliveryLoc = useDeliveryLocation(s => s.setLocation)
  const navigate = useNavigate()
  const isMobile = useIsMobile()

  const activeItems = useMemo(() => {
    // Always preserve all cart items; if arriving via legacy ?mode=buynow and cart is empty, use buyNowItem
    if (cartItems.length > 0) return cartItems
    if (buyNowItem) return [buyNowItem]
    return []
  }, [cartItems, buyNowItem])

  const [form, setForm] = useState({
    fullName: user?.fullName || '',
    phone: user?.phone || '',
    deliveryType: 'INSTANT', // 'INSTANT' | 'BULK'
    hall: savedLocation?.name || user?.hall || '',
    latitude: savedLocation?.latitude ?? null,
    longitude: savedLocation?.longitude ?? null,
    room: user?.room || '',
    pickupPointId: '',
    pickupSlot: '',
    paymentMethod: 'PAYSTACK',
  })

  const [pickupPoints, setPickupPoints] = useState(DEFAULT_PICKUP_POINTS)
  const [bulkSlots, setBulkSlots] = useState(() => getBulkSlots())
  const [payConfig, setPayConfig] = useState({ paystackMode: 'live', paystackEnabled: true })
  const [quote, setQuote] = useState(null)
  const [gpsBusy, setGpsBusy] = useState(false)
  const [gpsMsg, setGpsMsg] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [step, setStep] = useState('form')
  // Require explicit confirmation whenever a previous saved location is pre-filled,
  // because the buyer might not be at that location for this new order.
  const hasPrefilledLocation = Boolean(savedLocation?.name || user?.hall)
  const [locationConfirmed, setLocationConfirmed] = useState(!hasPrefilledLocation)
  const [editingLocation, setEditingLocation] = useState(!hasPrefilledLocation)

  // Refresh cart stock/prices & load payment gateway mode on mount
  useEffect(() => {
    refreshCart()
    api.get('/payments/config', { silent: true })
      .then(res => setPayConfig(res.data))
      .catch(() => {})
  }, [])

  // Fetch central pickup points & open batch slots (sorted by buyer coords if known)
  useEffect(() => {
    const params = {}
    if (form.latitude != null && form.longitude != null) {
      params.lat = form.latitude
      params.lng = form.longitude
    }
    api.get('/pickup-points', { params, silent: true })
      .then(res => {
        const pts = res.data.pickupPoints?.length ? res.data.pickupPoints : DEFAULT_PICKUP_POINTS
        const slots = res.data.slots?.length ? res.data.slots : getBulkSlots()
        setPickupPoints(pts)
        setBulkSlots(slots)
        setForm(prev => ({
          ...prev,
          pickupPointId: prev.pickupPointId && pts.some(p => p.id === prev.pickupPointId || p.code === prev.pickupPointId)
            ? prev.pickupPointId
            : (pts[0]?.id || pts[0]?.code || ''),
          pickupSlot: prev.pickupSlot && slots.some(s => s.id === prev.pickupSlot)
            ? prev.pickupSlot
            : (slots[0]?.id || '12:00'),
        }))
      })
      .catch(() => {
        const ranked = rankPickupPoints(
          DEFAULT_PICKUP_POINTS,
          form.latitude != null ? { latitude: form.latitude, longitude: form.longitude } : null
        )
        const slots = getBulkSlots()
        setPickupPoints(ranked)
        setBulkSlots(slots)
        setForm(prev => ({
          ...prev,
          pickupPointId: prev.pickupPointId || ranked[0]?.id || '',
          pickupSlot: prev.pickupSlot || slots[0]?.id || '12:00',
        }))
      })
  }, [form.latitude, form.longitude])

  // Browser back-button cache safety
  useEffect(() => {
    const onShow = (e) => {
      if (e.persisted) {
        setStep('review')
        setLoading(false)
      }
    }
    window.addEventListener('pageshow', onShow)
    return () => window.removeEventListener('pageshow', onShow)
  }, [])

  const rankedPoints = useMemo(() => {
    const coords = form.latitude != null && form.longitude != null
      ? { latitude: form.latitude, longitude: form.longitude }
      : null
    return coords ? rankPickupPoints(pickupPoints, coords) : pickupPoints
  }, [pickupPoints, form.latitude, form.longitude])

  const closestPoint = rankedPoints[0] || null
  const selectedPoint =
    rankedPoints.find(p => p.id === form.pickupPointId || p.code === form.pickupPointId) ||
    closestPoint
  const selectedSlot = bulkSlots.find(s => s.id === form.pickupSlot) || bulkSlots[0]

  const buyerLocationObj = useMemo(
    () => ({ name: form.hall, latitude: form.latitude, longitude: form.longitude }),
    [form.hall, form.latitude, form.longitude]
  )

  // Local immediate fee computation (mirrors server formula)
  const instantPricing = useMemo(
    () => groupByStore(activeItems, { deliveryType: 'INSTANT', buyerLocation: buyerLocationObj, locations }),
    [activeItems, buyerLocationObj, locations]
  )
  const bulkPricing = useMemo(
    () => groupByStore(activeItems, { deliveryType: 'BULK', buyerLocation: buyerLocationObj, pickupPoint: selectedPoint, locations }),
    [activeItems, buyerLocationObj, selectedPoint, locations]
  )

  // Stable primitive signature so quote API only fires when pricing inputs truly change (prevents button lag!)
  const quoteSignature = useMemo(() => {
    const vendorIds = [...new Set(activeItems.map(i => i.vendorId || i.vendor?.id).filter(Boolean))].sort().join(',')
    const subtotalVal = activeItems.reduce((s, i) => s + i.price * i.qty, 0)
    return `${vendorIds}|${subtotalVal}|${form.hall}|${form.latitude ?? ''}|${form.longitude ?? ''}|${form.deliveryType}|${selectedPoint?.id || selectedPoint?.code || ''}`
  }, [activeItems, form.hall, form.latitude, form.longitude, form.deliveryType, selectedPoint?.id, selectedPoint?.code])

  // Live server quote sync so fees are guaranteed 100% identical to server checkout
  useEffect(() => {
    if (activeItems.length === 0) return
    const vendorIds = [...new Set(activeItems.map(i => i.vendorId || i.vendor?.id).filter(Boolean))]
    const subtotalVal = activeItems.reduce((s, i) => s + i.price * i.qty, 0)
    const timer = setTimeout(() => {
      api.post('/locations/quote', {
        vendorIds,
        subtotal: subtotalVal,
        deliveryHall: form.hall,
        deliveryLat: form.latitude,
        deliveryLng: form.longitude,
        deliveryType: form.deliveryType,
        pickupPointId: selectedPoint?.id || selectedPoint?.code || null,
      }, { silent: true })
        .then(res => setQuote(res.data))
        .catch(() => {})
    }, 250)
    return () => clearTimeout(timer)
  }, [quoteSignature])

  const activePricing = form.deliveryType === 'BULK' ? bulkPricing : instantPricing
  const groups = activePricing.groups
  const subtotal = activePricing.subtotal
  const delivery = quote ? quote.deliveryFee : activePricing.delivery
  const serviceFee = quote ? quote.serviceFee : activePricing.serviceFee
  const total = subtotal + delivery + serviceFee
  const bulkSavings = quote?.comparison?.bulkSavings ??
    Math.max(0, (instantPricing.delivery + instantPricing.serviceFee) - (bulkPricing.delivery + bulkPricing.serviceFee))
  const manyStores = groups.length > 1

  const problems = activeItems.filter(i => problemOf(i))
  const blocked = problems.length > 0

  const inp = {
    width: '100%', padding: '11px 14px',
    border: '1px solid #E4DDD3', borderRadius: 8,
    fontSize: isMobile ? 15 : 13, outline: 'none',
    backgroundColor: 'white', boxSizing: 'border-box',
    fontFamily: 'Inter, sans-serif', color: '#2B2B2B',
    transition: 'border-color 0.15s',
  }
  const lbl = {
    fontSize: 10, fontWeight: 800,
    letterSpacing: '0.12em', color: '#39332E',
    marginBottom: 5, display: 'block',
  }

  function handleChange(k, v) {
    setForm(p => ({ ...p, [k]: v }))
    setError('')
  }

  function handleLocationChange(loc) {
    setForm(p => {
      const next = {
        ...p,
        hall: loc.name,
        latitude: loc.latitude ?? null,
        longitude: loc.longitude ?? null,
      }
      // When in Bulk mode and buyer types/selects a place with coords, auto-pick its closest hub
      if (p.deliveryType === 'BULK' && loc.latitude != null && loc.longitude != null) {
        const ranked = rankPickupPoints(pickupPoints, { latitude: loc.latitude, longitude: loc.longitude })
        if (ranked[0]) next.pickupPointId = ranked[0].id || ranked[0].code
      }
      return next
    })
    if (loc.name && loc.name.trim()) {
      setDeliveryLoc(loc)
      setLocationConfirmed(true)
    } else {
      setLocationConfirmed(false)
    }
    setError('')
  }

  async function detectClosestHub() {
    setGpsBusy(true)
    setGpsMsg('Requesting location access…')
    setError('')
    try {
      const result = await getVerifiedCurrentLocation(locations, setGpsMsg)
      const ranked = rankPickupPoints(pickupPoints, { latitude: result.latitude, longitude: result.longitude })
      const nearest = ranked[0]
      setDeliveryLoc(result)
      setLocationConfirmed(true)
      setEditingLocation(true)
      setForm(prev => ({
        ...prev,
        hall: result.name,
        latitude: result.latitude,
        longitude: result.longitude,
        pickupPointId: nearest ? (nearest.id || nearest.code) : prev.pickupPointId,
      }))
      toast.success(nearest
        ? `Location verified! Closest hub: ${nearest.name}${nearest.distanceKm != null ? ` (${formatDistance(nearest.distanceKm)})` : ''}.`
        : 'Location verified!')
    } catch (err) {
      setError(err.message || 'Could not detect your location. Type your area or tap any hub on the map.')
    } finally {
      setGpsBusy(false)
      setGpsMsg('')
    }
  }

  function handleQtyChange(key, nextQty) {
    if (isBuyNow) updateBuyNowQty(nextQty)
    else updateQty(key, nextQty)
  }

  function handleReview() {
    if (!form.fullName.trim()) return setError('Please enter your full name.')
    if (!form.phone.trim()) return setError('Please enter your phone number.')
    if (form.deliveryType === 'INSTANT') {
      if (!form.hall.trim()) return setError('Please type or select your delivery location.')
      if (!locationConfirmed) {
        return setError('Please confirm your delivery location for this order, or change it if you are somewhere else.')
      }
    }
    if (form.deliveryType === 'BULK' && !selectedPoint) {
      return setError('Please select a central Pickup Point for Bulk Delivery.')
    }
    if (form.deliveryType === 'BULK' && !selectedSlot) {
      return setError('Please select a pickup time slot.')
    }
    if (blocked) return setError('Some items need attention before checkout. Please fix them first.')
    setError('')
    setStep('review')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function handlePlaceOrder() {
    if (blocked) {
      setError('Some items need attention before checkout.')
      return
    }

    setStep('processing')
    setLoading(true)

    let created = null
    try {
      if (activeItems.some(i => !(i.vendorId || i.vendor?.id))) {
        throw new Error('Some items are missing vendor info. Please remove and add them again.')
      }

      const res = await api.post('/orders/checkout', {
        items: activeItems.map(item => ({
          productId: item.id,
          unitId: item.unitId || null,
          unitLabel: item.unitLabel || getUnitLabel(item),
          quantity: item.qty,
        })),
        deliveryType: form.deliveryType,
        deliveryHall: form.deliveryType === 'BULK' ? selectedPoint.name : form.hall.trim(),
        deliveryLat: form.deliveryType === 'BULK' ? selectedPoint.latitude : form.latitude,
        deliveryLng: form.deliveryType === 'BULK' ? selectedPoint.longitude : form.longitude,
        deliveryRoom: form.deliveryType === 'BULK' ? selectedPoint.address : (form.room || ''),
        pickupPointId: form.deliveryType === 'BULK' ? (selectedPoint.id || selectedPoint.code) : null,
        pickupSlot: form.deliveryType === 'BULK' ? selectedSlot.id : null,
        recipientName: form.fullName.trim(),
        recipientPhone: form.phone.trim(),
        paymentMethod: form.paymentMethod,
      })
      created = res.data

      const modeQuery = isBuyNow ? '&mode=buynow' : ''

      if (form.paymentMethod === 'BANK_TRANSFER') {
        navigate(`/order-confirmation?bankTransfer=1&groupId=${created.group.id}${modeQuery}`, { replace: true })
        return
      }

      if (form.paymentMethod === 'OPAY') {
        const payRes = await api.post('/payments/opay/initialize', { groupId: created.group.id })
        window.location.href = payRes.data.cashierUrl
        return
      }

      const payRes = await api.post('/payments/initialize', { groupId: created.group.id })
      window.location.href = payRes.data.authorizationUrl
      return
    } catch (err) {
      console.error(err)
      if (created) {
        toast.error('Your order was saved, but the payment screen did not open. Complete payment from your orders.')
        navigate(created.orders.length > 1 ? '/orders' : `/orders/${created.orders[0].id}`)
        return
      }
      setError(err.response?.data?.error || err.message || 'Something went wrong. Please try again.')
      setStep('review')
      refreshCart()
    } finally {
      setLoading(false)
    }
  }

  if (step === 'processing') {
    return (
      <div style={{
        minHeight: '100vh', backgroundColor: '#F7F4EF',
        display: 'flex', alignItems: 'center',
        justifyContent: 'center', flexDirection: 'column',
        fontFamily: 'Inter, sans-serif', gap: 20, padding: 24,
      }}>
        <div style={{
          width: 56, height: 56, borderRadius: '50%',
          border: '3px solid #BE6B1A', borderTopColor: 'transparent',
          animation: 'spin 0.8s linear infinite',
        }} />
        <style>{`@keyframes spin { to { transform: rotate(360deg) } }`}</style>
        <div style={{ textAlign: 'center' }}>
          <h2 style={{ fontSize: 20, fontWeight: 800, marginBottom: 8, color: '#1D1D1D' }}>
            Creating your {manyStores ? 'orders' : 'order'}…
          </h2>
          <p style={{ fontSize: 14, color: '#9C9488' }}>
            {form.paymentMethod === 'BANK_TRANSFER'
              ? 'Preparing your free Escrow bank transfer details…'
              : 'Opening secure Paystack checkout…'}
          </p>
        </div>
      </div>
    )
  }

  if (activeItems.length === 0) {
    return (
      <div style={{
        minHeight: '100vh', backgroundColor: '#F7F4EF',
        display: 'flex', flexDirection: 'column', alignItems: 'center',
        justifyContent: 'center', padding: '24px 16px', fontFamily: 'Inter, sans-serif',
      }}>
        <div style={{
          backgroundColor: 'white', border: '1px solid #E4DDD3', borderRadius: 16,
          padding: '28px 24px', maxWidth: 400, width: '100%', textAlign: 'center',
        }}>
          <ShoppingCart size={34} color="#BE6B1A" style={{ marginBottom: 12 }} />
          <h2 style={{ fontSize: 20, fontWeight: 900, margin: '0 0 8px', color: '#1D1D1D' }}>
            Your checkout is empty
          </h2>
          <p style={{ fontSize: 13, color: '#7F766B', margin: '0 0 20px', lineHeight: 1.6 }}>
            Add products to your cart first, then return here to complete your Instant or Bulk Pickup order.
          </p>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => navigate('/marketplace')}
              style={{
                padding: '11px 20px', borderRadius: 10, border: 'none',
                backgroundColor: '#BE6B1A', color: 'white', fontWeight: 800, fontSize: 13, cursor: 'pointer',
              }}
            >
              Browse Marketplace
            </button>
            <button
              type="button"
              onClick={() => navigate('/cart')}
              style={{
                padding: '11px 20px', borderRadius: 10, border: '1.5px solid #E4DDD3',
                backgroundColor: 'white', color: '#1D1D1D', fontWeight: 700, fontSize: 13, cursor: 'pointer',
              }}
            >
              View Cart
            </button>
          </div>
        </div>
      </div>
    )
  }

  const attentionBox = blocked && (
    <div style={{
      display: 'flex', gap: 8, alignItems: 'flex-start',
      padding: '11px 14px', backgroundColor: '#FEF2F2',
      border: '1px solid #FECACA', borderRadius: 8,
      fontSize: 12, color: '#B91C1C', fontWeight: 500, marginBottom: 12, lineHeight: 1.5,
    }}>
      <AlertCircle size={14} style={{ flexShrink: 0, marginTop: 2 }} />
      <span>Some items are sold out or exceed available stock. Adjust quantity or remove them before checkout.</span>
    </div>
  )

  return (
    <div style={{
      minHeight: '100vh', backgroundColor: '#F7F4EF',
      display: 'flex', flexDirection: 'column',
      fontFamily: 'Inter, sans-serif',
    }}>
      {/* Top nav */}
      <div style={{
        borderBottom: '1px solid rgba(0,0,0,0.06)',
        padding: isMobile ? '0 16px' : '0 32px',
        height: 52, display: 'flex', alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#F7F4EF', position: 'sticky', top: 0, zIndex: 50,
      }}>
        <Link to="/" style={{ fontWeight: 900, fontSize: 15, color: '#1D1D1D', textDecoration: 'none' }}>
          BUYLENCE
        </Link>
        {!isMobile && (
          <div style={{ display: 'flex', gap: 24 }}>
            {[{ label: 'Shop', to: '/marketplace' }, { label: 'Cart', to: '/cart' }, { label: 'Orders', to: '/orders' }].map(l => (
              <Link key={l.label} to={l.to} style={{ fontSize: 13, color: '#7F766B', textDecoration: 'none', fontWeight: 500 }}>
                {l.label}
              </Link>
            ))}
          </div>
        )}
        <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
          <Link to="/cart"><ShoppingCart size={18} color="#1D1D1D" /></Link>
          <Link to="/dashboard"><User size={18} color="#1D1D1D" /></Link>
        </div>
      </div>

      {/* Main container */}
      <div style={{
        flex: 1, maxWidth: 960, margin: '0 auto', width: '100%',
        padding: isMobile ? '20px 16px 100px' : '32px 28px 64px',
      }}>
        <div style={{
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          gap: 10, flexWrap: 'wrap', marginBottom: 14,
        }}>
          <button
            type="button"
            onClick={() => step === 'review' ? setStep('form') : navigate('/cart')}
            style={{
              display: 'flex', alignItems: 'center', gap: 6,
              background: 'none', border: 'none', color: '#7F766B', cursor: 'pointer',
              fontSize: 12, fontWeight: 600, letterSpacing: '0.08em', padding: 0,
            }}
          >
            <ArrowLeft size={14} />
            {step === 'review' ? 'BACK TO DETAILS' : 'BACK TO CART'}
          </button>

          <Link
            to="/marketplace"
            style={{
              fontSize: 12, fontWeight: 800, color: '#BE6B1A', textDecoration: 'none',
              backgroundColor: '#FFF3E4', border: '1px solid #F0D9C0',
              padding: '6px 12px', borderRadius: 999,
            }}
          >
            + Add More Items ({activeItems.reduce((s, i) => s + i.qty, 0)} in cart)
          </Link>
        </div>

        <div style={{ marginBottom: 18 }}>
          <h1 style={{
            fontSize: isMobile ? 26 : 38, fontWeight: 900, letterSpacing: '-1px',
            margin: '0 0 4px', color: '#1D1D1D', lineHeight: 1.08,
          }}>
            {step === 'review' ? 'REVIEW ORDER' : 'CHECKOUT'}
          </h1>
          <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', color: '#9C9488', margin: 0 }}>
            {step === 'review' ? 'CONFIRM DELIVERY & PAYMENT' : 'CHOOSE INSTANT OR BULK PICKUP DELIVERY'}
          </p>
        </div>

        {/* Grid */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: isMobile ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) 320px',
          gap: 20, alignItems: 'start',
        }}>
          {/* Left column */}
          <div style={{ minWidth: 0 }}>
            {step === 'form' ? (
              <>
                {attentionBox}

                {/* 01 Contact */}
                <Section number="01" title="CONTACT INFORMATION">
                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr',
                    gap: 12,
                  }}>
                    <div>
                      <label style={lbl}>FULL NAME</label>
                      <input
                        type="text" value={form.fullName}
                        onChange={e => handleChange('fullName', e.target.value)}
                        placeholder="Adewole Johnson"
                        style={inp}
                      />
                    </div>
                    <div>
                      <label style={lbl}>PHONE NUMBER</label>
                      <input
                        type="tel" value={form.phone}
                        onChange={e => handleChange('phone', e.target.value)}
                        placeholder="+234 812 345 6789"
                        style={inp}
                      />
                    </div>
                  </div>
                  <p style={{
                    display: 'flex', alignItems: 'center', gap: 6,
                    fontSize: 11, color: '#7F766B', margin: '10px 0 0',
                  }}>
                    <Mail size={12} color="#BE6B1A" />
                    Order updates &amp; your 6-digit verification code are sent free via <strong>In-App Notifications &amp; Email</strong> ({user?.email || 'your email'}).
                  </p>
                </Section>

                {/* 02 Delivery Mode & Location */}
                <Section number="02" title="DELIVERY METHOD & LOCATION">
                  {/* Mode Switcher: Instant vs Bulk */}
                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr',
                    gap: 10, marginBottom: 16,
                  }}>
                    {/* Instant Delivery */}
                    <button
                      type="button"
                      onClick={() => handleChange('deliveryType', 'INSTANT')}
                      style={{
                        textAlign: 'left', padding: '14px', borderRadius: 12,
                        border: `2px solid ${form.deliveryType === 'INSTANT' ? '#BE6B1A' : '#E4DDD3'}`,
                        backgroundColor: form.deliveryType === 'INSTANT' ? '#FFF8F2' : 'white',
                        cursor: 'pointer', fontFamily: 'Inter, sans-serif',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13.5, fontWeight: 900, color: '#1D1D1D' }}>
                          <Zap size={15} color="#BE6B1A" /> Instant Delivery
                        </span>
                        <span style={{ fontSize: 13, fontWeight: 900, color: '#BE6B1A' }}>
                          ₦{(quote?.comparison?.instant?.deliveryFee ?? instantPricing.delivery).toLocaleString()}
                        </span>
                      </div>
                      <p style={{ fontSize: 11.5, color: '#6E665C', margin: 0, lineHeight: 1.5 }}>
                        Direct rider dispatch to your hall gate or address. Priced dynamically by distance &amp; zone.
                      </p>
                    </button>

                    {/* Bulk Delivery */}
                    <button
                      type="button"
                      onClick={() => handleChange('deliveryType', 'BULK')}
                      style={{
                        textAlign: 'left', padding: '14px', borderRadius: 12,
                        border: `2px solid ${form.deliveryType === 'BULK' ? '#16A34A' : '#E4DDD3'}`,
                        backgroundColor: form.deliveryType === 'BULK' ? '#F0FDF4' : 'white',
                        cursor: 'pointer', fontFamily: 'Inter, sans-serif',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13.5, fontWeight: 900, color: '#1D1D1D' }}>
                          <Package size={15} color="#16A34A" /> Bulk Pickup
                        </span>
                        <span style={{ fontSize: 13, fontWeight: 900, color: '#16A34A' }}>
                          ₦{(quote?.comparison?.bulk?.deliveryFee ?? bulkPricing.delivery).toLocaleString()}
                        </span>
                      </div>
                      <p style={{ fontSize: 11.5, color: '#5A5550', margin: '0 0 6px', lineHeight: 1.5 }}>
                        Fixed shuttle drops to central campus hubs &amp; Mayfair at 8am, 12pm, 3pm &amp; 6pm. Verified by a Pickup Manager.
                      </p>
                      {bulkSavings > 0 && (
                        <span style={{
                          display: 'inline-block', fontSize: 10, fontWeight: 800,
                          backgroundColor: '#DCFCE7', color: '#166534',
                          padding: '2px 8px', borderRadius: 999,
                        }}>
                          SAVE ₦{bulkSavings.toLocaleString()} vs Instant
                        </span>
                      )}
                    </button>
                  </div>

                  {/* INSTANT DELIVERY DETAILS */}
                  {form.deliveryType === 'INSTANT' ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                      {/* Explicit confirmation prompt if a previous saved location is pre-filled */}
                      {!locationConfirmed && form.hall ? (
                        <div style={{
                          backgroundColor: '#FFFBEB', border: '1.5px solid #F59E0B',
                          borderRadius: 12, padding: '14px 16px',
                        }}>
                          <p style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.08em', color: '#B45309', margin: '0 0 4px' }}>
                            CONFIRM LOCATION FOR THIS ORDER
                          </p>
                          <p style={{ fontSize: 13, color: '#1D1D1D', margin: '0 0 12px', lineHeight: 1.5 }}>
                            Your last saved location is <strong>{form.hall}</strong>. Are you receiving this order there?
                          </p>
                          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              onClick={() => { setLocationConfirmed(true); setEditingLocation(false); setError('') }}
                              style={{
                                padding: '9px 14px', borderRadius: 8, border: 'none',
                                backgroundColor: '#16A34A', color: 'white',
                                fontSize: 12, fontWeight: 800, cursor: 'pointer',
                                display: 'inline-flex', alignItems: 'center', gap: 5,
                                fontFamily: 'Inter, sans-serif',
                              }}
                            >
                              <CheckCircle2 size={14} /> Yes, deliver to {form.hall}
                            </button>
                            <button
                              type="button"
                              onClick={() => { setEditingLocation(true); setLocationConfirmed(false) }}
                              style={{
                                padding: '9px 14px', borderRadius: 8,
                                border: '1.5px solid #BE6B1A', backgroundColor: 'white',
                                color: '#9A5412', fontSize: 12, fontWeight: 700,
                                cursor: 'pointer', fontFamily: 'Inter, sans-serif',
                              }}
                            >
                              No, type / locate another place
                            </button>
                          </div>
                        </div>
                      ) : locationConfirmed && !editingLocation && form.hall ? (
                        <div style={{
                          backgroundColor: '#F0FDF4', border: '1px solid #BBF7D0',
                          borderRadius: 10, padding: '12px 14px',
                          display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10,
                        }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <CheckCircle2 size={16} color="#16A34A" />
                            <div>
                              <p style={{ fontSize: 10, fontWeight: 800, color: '#166534', margin: 0, letterSpacing: '0.06em' }}>
                                CONFIRMED FOR THIS ORDER
                              </p>
                              <p style={{ fontSize: 13.5, fontWeight: 800, color: '#1D1D1D', margin: 0 }}>
                                {form.hall}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setEditingLocation(true)}
                            style={{
                              background: 'none', border: 'none', cursor: 'pointer',
                              fontSize: 12, fontWeight: 800, color: '#BE6B1A', fontFamily: 'Inter, sans-serif',
                            }}
                          >
                            Change
                          </button>
                        </div>
                      ) : null}

                      {editingLocation && (
                        <LocationPicker
                          variant="dropdown"
                          value={form.hall}
                          latitude={form.latitude}
                          longitude={form.longitude}
                          onChange={handleLocationChange}
                          label="SELECT DELIVERY LOCATION (OR USE CURRENT GPS)"
                          placeholder="Type custom hall, hostel, street or landmark..."
                          inputStyle={inp}
                          labelStyle={lbl}
                        />
                      )}

                      <div>
                        <label style={lbl}>ROOM / BLOCK / DIRECTIONS (OPTIONAL)</label>
                        <input
                          type="text" value={form.room}
                          onChange={e => handleChange('room', e.target.value)}
                          placeholder="e.g. Block A, Room 201, or 'beside Mayfair Pharmacy'"
                          style={inp}
                        />
                      </div>
                    </div>
                  ) : (
                    /* BULK DELIVERY: DROPDOWN LOCATION + CENTRAL PICKUP HUB DROPDOWN + GOOGLE MAP + TIME SLOTS */
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                      {/* Flexible dropdown location OR GPS so buyers can find the closest hub */}
                      <div style={{
                        backgroundColor: '#FAF8F5', border: '1px solid #E8E1D7',
                        borderRadius: 10, padding: '12px 14px',
                      }}>
                        <LocationPicker
                          variant="dropdown"
                          value={form.hall}
                          latitude={form.latitude}
                          longitude={form.longitude}
                          onChange={handleLocationChange}
                          label="YOUR AREA (HELPS PICK CLOSEST HUB AUTOMATICALLY)"
                          placeholder="Type where you'll be for pickup..."
                          showMapToggle={false}
                          inputStyle={inp}
                          labelStyle={lbl}
                        />
                        <p style={{ fontSize: 11, color: '#7F766B', margin: '8px 0 0', lineHeight: 1.5 }}>
                          Choose your area or tap <strong>Use my current location</strong> — we automatically highlight the closest pickup hub below.
                        </p>
                      </div>

                      {/* Central Pickup Point Dropdown */}
                      <div>
                        <label style={lbl}>SELECT CENTRAL PICKUP HUB</label>
                        <div style={{ position: 'relative' }}>
                          <Package
                            size={14}
                            color="#16A34A"
                            style={{
                              position: 'absolute', left: 12, top: '50%',
                              transform: 'translateY(-50%)', pointerEvents: 'none',
                            }}
                          />
                          <select
                            value={selectedPoint?.id || selectedPoint?.code || ''}
                            onChange={e => handleChange('pickupPointId', e.target.value)}
                            style={{
                              ...inp,
                              paddingLeft: 34,
                              cursor: 'pointer',
                              fontWeight: 700,
                              borderColor: '#16A34A',
                              backgroundColor: '#F0FDF4',
                            }}
                          >
                            {rankedPoints.map((pt, idx) => {
                              const ptKey = pt.id || pt.code
                              const isClosest = idx === 0 && pt.distanceKm != null
                              const zoneTag = pt.zone === 'OFF_CAMPUS' ? 'Off-Campus' : 'Campus'
                              const distTag = pt.distanceKm != null ? ` · ${formatDistance(pt.distanceKm)}` : ''
                              return (
                                <option key={ptKey} value={ptKey}>
                                  {isClosest ? '★ CLOSEST — ' : ''}{pt.name} ({zoneTag}{distTag}) — ₦{pt.bulkFee}
                                </option>
                              )
                            })}
                          </select>
                        </div>

                        {/* Selected hub detail card */}
                        {selectedPoint && (
                          <div style={{
                            marginTop: 8, padding: '11px 14px', borderRadius: 10,
                            backgroundColor: '#F0FDF4', border: '1px solid #BBF7D0',
                            display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10,
                          }}>
                            <div style={{ minWidth: 0 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 3 }}>
                                <MapPin size={13} color="#16A34A" />
                                <span style={{ fontSize: 13, fontWeight: 800, color: '#1D1D1D' }}>{selectedPoint.name}</span>
                                <span style={{
                                  fontSize: 9.5, fontWeight: 700, padding: '2px 6px', borderRadius: 4,
                                  backgroundColor: selectedPoint.zone === 'OFF_CAMPUS' ? '#FEF3C7' : '#DCFCE7',
                                  color: selectedPoint.zone === 'OFF_CAMPUS' ? '#92400E' : '#166534',
                                }}>
                                  {selectedPoint.zone === 'OFF_CAMPUS' ? 'OFF-CAMPUS HUB' : 'CAMPUS HUB'}
                                </span>
                              </div>
                              <p style={{ fontSize: 11.5, color: '#5A5550', margin: 0 }}>
                                {selectedPoint.address}
                                {selectedPoint.distanceKm != null ? ` · ${formatDistance(selectedPoint.distanceKm)} away` : ''}
                              </p>
                            </div>
                            <span style={{ fontSize: 14, fontWeight: 900, color: '#16A34A', flexShrink: 0 }}>
                              ₦{selectedPoint.bulkFee}
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Google Maps Campus + Mayfair View */}
                      <InteractiveMap
                        userLocation={form.latitude != null ? { latitude: form.latitude, longitude: form.longitude, name: form.hall } : null}
                        pickupPoints={rankedPoints}
                        selectedPickupId={selectedPoint?.id || selectedPoint?.code}
                        closestPickupId={closestPoint?.distanceKm != null ? (closestPoint.id || closestPoint.code) : null}
                        onSelectPickup={pt => handleChange('pickupPointId', pt.id || pt.code)}
                        onRequestGps={detectClosestHub}
                        gpsLoading={gpsBusy}
                        height={240}
                      />

                      {/* Batch Pickup Time & Order Cutoff Slots */}
                      <div>
                        <label style={lbl}>CHOOSE PICKUP TIME &amp; ORDER CUTOFF</label>
                        <div style={{
                          display: 'grid',
                          gridTemplateColumns: isMobile ? '1fr 1fr' : 'repeat(4, 1fr)',
                          gap: 8,
                        }}>
                          {bulkSlots.map(slot => {
                            const active = selectedSlot?.id === slot.id
                            return (
                              <button
                                key={slot.id}
                                type="button"
                                onClick={() => handleChange('pickupSlot', slot.id)}
                                style={{
                                  padding: '10px 10px', borderRadius: 10, textAlign: 'left',
                                  border: `1.5px solid ${active ? '#16A34A' : '#E4DDD3'}`,
                                  backgroundColor: active ? '#F0FDF4' : 'white',
                                  cursor: 'pointer', fontFamily: 'Inter, sans-serif',
                                }}
                              >
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                                  <span style={{
                                    fontSize: 9.5, fontWeight: 800,
                                    color: slot.isOpenToday ? '#16A34A' : '#9C9488',
                                  }}>
                                    {slot.dayLabel.toUpperCase()}
                                  </span>
                                  <Clock size={11} color={active ? '#16A34A' : '#9C9488'} />
                                </div>
                                <p style={{ fontSize: 15, fontWeight: 900, color: '#1D1D1D', margin: '0 0 2px' }}>
                                  {slot.pickupTime}
                                </p>
                                <p style={{ fontSize: 10, color: '#7F766B', margin: 0, fontWeight: 600 }}>
                                  Order by {slot.cutoffTime}
                                </p>
                                {slot.isOpenToday && (
                                  <p style={{ fontSize: 9.5, color: '#BE6B1A', fontWeight: 800, margin: '3px 0 0' }}>
                                    {formatCutoffCountdown(slot.minutesUntilCutoff)}
                                  </p>
                                )}
                              </button>
                            )
                          })}
                        </div>
                      </div>
                    </div>
                  )}
                </Section>

                {/* 03 Payment */}
                <Section number="03" title="PAYMENT METHOD (ESCROW PROTECTED)">
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {PAYMENT_OPTIONS.map(pm => {
                      const Icon = pm.Icon
                      const active = form.paymentMethod === pm.id
                      return (
                        <div
                          key={pm.id}
                          onClick={() => handleChange('paymentMethod', pm.id)}
                          style={{
                            padding: '14px',
                            border: `2px solid ${active ? '#BE6B1A' : '#E4DDD3'}`,
                            borderRadius: 10,
                            backgroundColor: active ? '#FFF8F2' : 'white',
                            cursor: 'pointer', transition: 'all 0.15s',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                            <div style={{
                              width: 16, height: 16, borderRadius: '50%',
                              border: `2px solid ${active ? '#BE6B1A' : '#C8B89A'}`,
                              backgroundColor: active ? '#BE6B1A' : 'white',
                              flexShrink: 0, marginTop: 2,
                            }} />
                            <div style={{ flex: 1 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 3, flexWrap: 'wrap' }}>
                                <Icon size={15} color="#BE6B1A" />
                                <span style={{ fontSize: 13, fontWeight: 800, color: '#1D1D1D' }}>{pm.label}</span>
                                {pm.badge && (
                                  <span style={{
                                    fontSize: 9, fontWeight: 800, letterSpacing: '0.07em',
                                    padding: '2px 7px', borderRadius: 4,
                                    backgroundColor: '#F0FDF4',
                                    color: '#16A34A',
                                  }}>
                                    {pm.id === 'PAYSTACK' ? 'INSTANT · ESCROW' : pm.badge}
                                  </span>
                                )}
                              </div>
                              <p style={{ fontSize: 11.5, color: '#7F766B', margin: 0 }}>{pm.desc}</p>
                            </div>
                          </div>
                        </div>
                      )
                    })}
                  </div>

                  <div style={{
                    marginTop: 12, backgroundColor: '#F7F4EF',
                    border: '1px solid rgba(0,0,0,0.06)', borderRadius: 8,
                    padding: '10px 12px', display: 'flex', gap: 8, alignItems: 'flex-start',
                  }}>
                    <ShieldCheck size={14} color="#BE6B1A" style={{ flexShrink: 0, marginTop: 1 }} />
                    <p style={{ fontSize: 11, color: '#6E665C', margin: 0, lineHeight: 1.6 }}>
                      <strong style={{ color: '#1D1D1D' }}>Buylence Escrow:</strong> Funds are held safely and released only after your 6-digit code is verified (by your Rider or Pickup Manager) and you confirm receipt.
                    </p>
                  </div>
                </Section>

                {error && (
                  <div style={{
                    display: 'flex', gap: 8, alignItems: 'center',
                    padding: '11px 14px', backgroundColor: '#FDECEC',
                    borderRadius: 8, fontSize: 12, color: '#B53B2F',
                    fontWeight: 600, marginBottom: 12,
                  }}>
                    <AlertCircle size={14} /> {error}
                  </div>
                )}

                {!isMobile && (
                  <button
                    type="button"
                    onClick={handleReview}
                    disabled={blocked}
                    style={{
                      width: '100%', padding: '14px',
                      background: 'linear-gradient(90deg, #9A662F 0%, #D09A5F 100%)',
                      color: 'white', border: 'none', borderRadius: 10,
                      fontWeight: 800, fontSize: 14,
                      cursor: blocked ? 'not-allowed' : 'pointer',
                      opacity: blocked ? 0.5 : 1, letterSpacing: '0.04em',
                    }}
                  >
                    REVIEW ORDER →
                  </button>
                )}
              </>
            ) : (
              /* STEP 2: REVIEW */
              <>
                {attentionBox}

                <ItemsCard
                  groups={groups}
                  isBuyNow={isBuyNow}
                  onQty={handleQtyChange}
                  onRemove={removeItem}
                  onSave={saveForLater}
                />

                <ReviewCard title="CONTACT INFORMATION" onEdit={() => setStep('form')}>
                  <ReviewRow label="Name" value={form.fullName} />
                  <ReviewRow label="Phone" value={form.phone} />
                  <ReviewRow label="Alerts" value={`In-App & Email (${user?.email || '—'})`} />
                </ReviewCard>

                <ReviewCard title="DELIVERY DETAILS" onEdit={() => setStep('form')}>
                  <ReviewRow
                    label="Mode"
                    value={form.deliveryType === 'BULK' ? 'Bulk Delivery (Central Pickup Hub)' : 'Instant Delivery (Direct Rider)'}
                  />
                  {form.deliveryType === 'BULK' ? (
                    <>
                      <ReviewRow label="Pickup Point" value={selectedPoint?.name || '—'} />
                      <ReviewRow label="Hub Address" value={selectedPoint?.address || '—'} />
                      <ReviewRow label="Pickup Batch" value={selectedSlot?.label || '—'} />
                      <ReviewRow label="Verification" value="6-digit code with Pickup Manager" />
                    </>
                  ) : (
                    <>
                      <ReviewRow label="Location" value={form.hall} />
                      <ReviewRow label="Room / Notes" value={form.room || '—'} />
                      {form.latitude !== null && <ReviewRow label="GPS Pin" value="Verified ✓" />}
                    </>
                  )}
                </ReviewCard>

                <ReviewCard title="PAYMENT METHOD" onEdit={() => setStep('form')}>
                  <ReviewRow label="Method" value={METHOD_LABEL[form.paymentMethod]} />
                  <ReviewRow label="Escrow" value="Protected ✓" />
                </ReviewCard>

                {isMobile && (
                  <div style={{
                    backgroundColor: 'white', border: '1px solid rgba(0,0,0,0.07)',
                    borderRadius: 12, padding: '16px 18px', marginBottom: 10,
                  }}>
                    <ReviewRow label="Subtotal" value={`₦${subtotal.toLocaleString()}`} />
                    <div style={{ height: 7 }} />
                    <ReviewRow
                      label={form.deliveryType === 'BULK' ? 'Bulk Hub Delivery' : 'Instant Delivery'}
                      value={`₦${delivery.toLocaleString()}`}
                    />
                    <div style={{ height: 7 }} />
                    <ReviewRow label="Platform Service Fee" value={`₦${serviceFee.toLocaleString()}`} />
                    <div style={{
                      display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                      borderTop: '1px solid rgba(0,0,0,0.06)', marginTop: 10, paddingTop: 10,
                    }}>
                      <span style={{ fontSize: 13, fontWeight: 800 }}>TOTAL</span>
                      <span style={{ fontSize: 18, fontWeight: 900, color: '#BE6B1A' }}>
                        ₦{total.toLocaleString()}
                      </span>
                    </div>
                  </div>
                )}

                <div style={{
                  display: 'flex', gap: 8, alignItems: 'flex-start',
                  backgroundColor: '#FFFBEB', border: '1px solid #FDE68A',
                  borderRadius: 10, padding: '12px 14px', marginBottom: 14,
                }}>
                  <Clock size={14} color="#B45309" style={{ flexShrink: 0, marginTop: 1 }} />
                  <p style={{ fontSize: 11, color: '#92400E', margin: 0, lineHeight: 1.6 }}>
                    {form.paymentMethod === 'BANK_TRANSFER'
                      ? 'On the next screen you will see our Escrow bank account details to complete your transfer.'
                      : `Your order is held for ${PAYMENT_WINDOW_MINUTES} minutes while you complete payment.`}
                  </p>
                </div>

                {error && (
                  <div style={{
                    display: 'flex', gap: 8, alignItems: 'center',
                    padding: '11px 14px', backgroundColor: '#FDECEC',
                    borderRadius: 8, fontSize: 12, color: '#B53B2F',
                    fontWeight: 600, marginBottom: 14,
                  }}>
                    <AlertCircle size={14} /> {error}
                  </div>
                )}

                {!isMobile && (
                  <button
                    type="button"
                    onClick={handlePlaceOrder}
                    disabled={loading || blocked}
                    style={{
                      width: '100%', padding: '15px',
                      background: 'linear-gradient(90deg, #9A662F 0%, #D09A5F 100%)',
                      color: 'white', border: 'none', borderRadius: 10,
                      fontWeight: 800, fontSize: 15,
                      cursor: loading || blocked ? 'not-allowed' : 'pointer',
                      opacity: loading || blocked ? 0.5 : 1,
                      display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                    }}
                  >
                    <ShieldCheck size={18} />
                    {form.paymentMethod === 'BANK_TRANSFER'
                      ? `PLACE ORDER & VIEW TRANSFER DETAILS (₦${total.toLocaleString()})`
                      : `PAY ₦${total.toLocaleString()} SECURELY`}
                  </button>
                )}
              </>
            )}
          </div>

          {/* Right sidebar summary (desktop) */}
          {!isMobile && (
            <div style={{
              backgroundColor: 'white',
              border: '1px solid rgba(0,0,0,0.07)',
              borderRadius: 12, padding: '20px',
              position: 'sticky', top: 68,
            }}>
              <h2 style={{ fontSize: 12, fontWeight: 800, letterSpacing: '0.1em', margin: '0 0 14px', color: '#1D1D1D' }}>
                ORDER SUMMARY
              </h2>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginBottom: 14 }}>
                {groups.map(group => (
                  <div key={group.vendorId}>
                    {manyStores && (
                      <p style={{
                        display: 'flex', alignItems: 'center', gap: 5,
                        fontSize: 10, fontWeight: 800, letterSpacing: '0.06em',
                        color: '#BE6B1A', margin: '0 0 8px',
                      }}>
                        <Store size={11} /> {group.storeName.toUpperCase()}
                      </p>
                    )}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      {group.items.map((item, i) => (
                        <div key={item.key || item.id || i} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <div style={{
                            width: 38, height: 38, borderRadius: 7,
                            backgroundColor: '#F0EDE8', flexShrink: 0, overflow: 'hidden',
                          }}>
                            {(item.img || item.images?.[0]) && (
                              <img
                                src={item.img || item.images[0]} alt={item.name}
                                referrerPolicy="no-referrer"
                                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                              />
                            )}
                          </div>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <p style={{ fontSize: 12, fontWeight: 700, margin: 0, color: '#1D1D1D' }}>
                              {item.name}
                            </p>
                            <p style={{ fontSize: 10.5, color: '#8C8479', margin: 0 }}>
                              ₦{item.price.toLocaleString()} / {getUnitLabel(item).toLowerCase()} × {item.qty}
                            </p>
                          </div>
                          <span style={{ fontSize: 12, fontWeight: 800 }}>
                            ₦{(item.price * item.qty).toLocaleString()}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              <div style={{ borderTop: '1px solid rgba(0,0,0,0.06)', paddingTop: 12, marginBottom: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 7 }}>
                  <span style={{ color: '#9C9488', fontWeight: 700 }}>SUBTOTAL</span>
                  <span style={{ fontWeight: 600 }}>₦{subtotal.toLocaleString()}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 7 }}>
                  <span style={{ color: '#9C9488', fontWeight: 700 }}>
                    {form.deliveryType === 'BULK' ? 'BULK HUB DELIVERY' : 'INSTANT DELIVERY'}
                  </span>
                  <span style={{ fontWeight: 700, color: form.deliveryType === 'BULK' ? '#16A34A' : '#1D1D1D' }}>
                    ₦{delivery.toLocaleString()}
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 7 }}>
                  <span style={{ color: '#9C9488', fontWeight: 700 }}>SERVICE FEE</span>
                  <span style={{ fontWeight: 600 }}>₦{serviceFee.toLocaleString()}</span>
                </div>
              </div>

              <div style={{
                display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                borderTop: '1px solid rgba(0,0,0,0.06)', paddingTop: 12, marginBottom: 14,
              }}>
                <span style={{ fontSize: 13, fontWeight: 800 }}>TOTAL</span>
                <span style={{ fontSize: 20, fontWeight: 900, color: '#BE6B1A' }}>
                  ₦{total.toLocaleString()}
                </span>
              </div>

              {form.deliveryType === 'BULK' && selectedPoint ? (
                <div style={{
                  backgroundColor: '#F0FDF4', border: '1px solid #BBF7D0',
                  borderRadius: 8, padding: '10px 12px', fontSize: 11.5, color: '#166534', lineHeight: 1.5,
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontWeight: 800, marginBottom: 3 }}>
                    <Package size={13} /> {selectedPoint.name}
                  </div>
                  <div>{selectedSlot?.label}</div>
                </div>
              ) : form.hall ? (
                <div style={{
                  backgroundColor: '#FFF8F2', border: '1px solid #F0D9C0',
                  borderRadius: 8, padding: '10px 12px', fontSize: 12, color: '#7A4F28',
                  display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600,
                }}>
                  <MapPin size={13} color="#BE6B1A" />
                  <span>{form.hall}{form.room ? ` · ${form.room}` : ''}</span>
                </div>
              ) : null}
            </div>
          )}
        </div>
      </div>

      {/* Mobile sticky bar */}
      {isMobile && (
        <div style={{
          position: 'fixed', bottom: 0, left: 0, right: 0,
          backgroundColor: 'white', borderTop: '1px solid rgba(0,0,0,0.08)',
          padding: '12px 16px', display: 'flex', alignItems: 'center',
          justifyContent: 'space-between', gap: 12, zIndex: 50,
          boxShadow: '0 -4px 20px rgba(0,0,0,0.08)',
        }}>
          <div>
            <p style={{ fontSize: 10.5, color: '#9C9488', margin: '0 0 2px', fontWeight: 700 }}>
              {form.deliveryType === 'BULK' ? 'Bulk Pickup Total' : 'Instant Delivery Total'}
            </p>
            <p style={{ fontSize: 18, fontWeight: 900, color: '#BE6B1A', margin: 0 }}>
              ₦{total.toLocaleString()}
            </p>
          </div>
          <button
            type="button"
            onClick={step === 'form' ? handleReview : handlePlaceOrder}
            disabled={loading || blocked}
            style={{
              flex: 1, maxWidth: 210, padding: '13px',
              background: 'linear-gradient(90deg, #9A662F 0%, #D09A5F 100%)',
              color: 'white', border: 'none', borderRadius: 10,
              fontWeight: 800, fontSize: 12.5,
              cursor: loading || blocked ? 'not-allowed' : 'pointer',
              opacity: loading || blocked ? 0.5 : 1,
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
            }}
          >
            <ShieldCheck size={15} />
            {step === 'form' ? 'REVIEW ORDER' : 'CONFIRM & PAY'}
          </button>
        </div>
      )}
    </div>
  )
}
