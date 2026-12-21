import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams, Link, Navigate } from 'react-router-dom'
import { CheckCircle, ShieldCheck, Building2, Copy, Check, Package, Zap, Clock } from 'lucide-react'
import Navbar from '../../components/common/Navbar'
import Footer from '../../components/common/Footer'
import { PageLoader } from '../../components/common/GlobalLoader'
import useCartStore from '../../store/cartStore'
import { useIsMobile } from '../../hooks/useWindowSize'
import api from '../../lib/axios'
import { toast } from '../../store/toastStore'

export default function Confirmation() {
  const navigate = useNavigate()
  const isMobile = useIsMobile()
  const [params] = useSearchParams()
  const clearCart = useCartStore(s => s.clearCart)
  const clearBuyNow = useCartStore(s => s.clearBuyNow)

  const reference = params.get('reference') || params.get('trxref')
  const groupId = params.get('groupId')
  const orderId = params.get('orderId')
  const isBankTransfer = params.get('bankTransfer') === '1'
  const isBuyNow = params.get('mode') === 'buynow'

  const [status, setStatus] = useState('verifying') // verifying | bank_transfer | transfer_submitted | done | failed
  const [orders, setOrders] = useState([])
  const [group, setGroup] = useState(null)
  const [bankDetails, setBankDetails] = useState(null)
  const [transferNote, setTransferNote] = useState('')
  const [submittingTransfer, setSubmittingTransfer] = useState(false)
  const [copiedAcct, setCopiedAcct] = useState(false)
  const [message, setMessage] = useState('')

  function clearPurchasedSource() {
    if (isBuyNow) clearBuyNow()
    else clearCart()
  }

  useEffect(() => {
    if (!reference && !groupId && !orderId) return

    let stop = false
    let timer
    let tries = 0

    function finish(list, grp = null) {
      if (stop) return
      setOrders(list)
      if (grp) setGroup(grp)
      clearPurchasedSource()
      setStatus('done')
    }

    function fail(text) {
      if (stop) return
      setMessage(text)
      setStatus('failed')
    }

    async function loadBankTransferFlow() {
      try {
        const [grpRes, bankRes] = await Promise.all([
          groupId ? api.get(`/orders/group/${groupId}`) : api.get(`/orders/${orderId}`),
          api.get('/payments/bank-details', { silent: true }),
        ])
        if (stop) return

        const list = groupId ? grpRes.data.orders : [grpRes.data.order]
        const grp = groupId ? grpRes.data.group : null
        setOrders(list)
        setGroup(grp)
        setBankDetails(bankRes.data)

        const alreadyPaid = grp ? grp.status === 'PAID' : list[0]?.paymentStatus !== 'PENDING'
        const alreadySubmitted = grp?.transferSubmittedAt || list[0]?.transferSubmittedAt

        if (alreadyPaid) {
          clearPurchasedSource()
          setStatus('done')
        } else if (alreadySubmitted) {
          clearPurchasedSource()
          setStatus('transfer_submitted')
        } else {
          setStatus('bank_transfer')
        }
      } catch (err) {
        fail(err.response?.data?.error || 'Could not load your order details.')
      }
    }

    async function confirmWithPaystack() {
      try {
        const res = await api.post(`/payments/verify/${reference}`)
        const list = res.data.orders || (res.data.order ? [res.data.order] : [])

        if (res.data.group?.id) {
          const full = await api.get(`/orders/group/${res.data.group.id}`)
          finish(full.data.orders, full.data.group)
        } else if (list[0]?.id) {
          const full = await api.get(`/orders/${list[0].id}`)
          finish([full.data.order])
        } else {
          finish(list)
        }
      } catch (err) {
        fail(err.response?.data?.error || 'We could not confirm your payment yet.')
      }
    }

    async function waitForPayment() {
      try {
        if (groupId) {
          const res = await api.get(`/orders/group/${groupId}`, { silent: true })
          if (stop) return
          if (res.data.group.status === 'PAID') return finish(res.data.orders, res.data.group)
          if (['EXPIRED', 'CANCELLED'].includes(res.data.group.status)) {
            return fail('This payment expired and the orders were cancelled.')
          }
        } else {
          const res = await api.get(`/orders/${orderId}`, { silent: true })
          if (stop) return
          if (res.data.order.paymentStatus !== 'PENDING') return finish([res.data.order])
          if (res.data.order.status === 'CANCELLED') {
            return fail('This order was cancelled.')
          }
        }
      } catch {}

      tries += 1
      if (tries >= 20) return fail('We have not received payment confirmation yet.')
      if (!stop) timer = setTimeout(waitForPayment, 3000)
    }

    if (isBankTransfer) loadBankTransferFlow()
    else if (reference) confirmWithPaystack()
    else waitForPayment()

    return () => {
      stop = true
      clearTimeout(timer)
    }
  }, [reference, groupId, orderId, isBankTransfer])

  async function handleSubmitTransfer(e) {
    e.preventDefault()
    if (!transferNote.trim()) {
      return toast.error('Please enter your account name or transfer reference.')
    }
    setSubmittingTransfer(true)
    try {
      await api.post('/payments/bank-transfer/submit', {
        groupId: groupId || undefined,
        orderId: !groupId ? orderId : undefined,
        transferNote: transferNote.trim(),
      })
      clearPurchasedSource()
      setStatus('transfer_submitted')
      toast.success('Transfer details sent! We will verify and notify you in-app and via email.')
    } catch (err) {
      toast.error(err.response?.data?.error || 'Could not submit transfer details.')
    } finally {
      setSubmittingTransfer(false)
    }
  }

  async function copyAccount() {
    if (!bankDetails?.accountNumber) return
    try {
      await navigator.clipboard.writeText(bankDetails.accountNumber)
      setCopiedAcct(true)
      setTimeout(() => setCopiedAcct(false), 1800)
    } catch {}
  }

  if (!reference && !groupId && !orderId) return <Navigate to="/orders" replace />
  if (status === 'verifying') return <PageLoader label="Confirming your order…" minHeight="100vh" />

  if (status === 'failed') {
    return (
      <div style={{
        minHeight: '100vh', display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center', gap: 14,
        padding: 24, textAlign: 'center', fontFamily: 'Inter, sans-serif',
        backgroundColor: '#F7F4EF',
      }}>
        <h1 style={{ fontSize: 24, fontWeight: 900, margin: 0 }}>Payment not confirmed</h1>
        <p style={{ fontSize: 14, color: '#7F766B', maxWidth: 380, margin: 0, lineHeight: 1.6 }}>
          {message} If money left your account, it will show on your order once confirmed.
        </p>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
          <button
            onClick={() => window.location.reload()}
            style={{
              padding: '12px 20px', borderRadius: 10, border: 'none',
              backgroundColor: '#1D1D1D', color: 'white', fontWeight: 700, cursor: 'pointer',
            }}
          >
            Check again
          </button>
          <Link to="/orders" style={{
            padding: '12px 20px', borderRadius: 10, border: '1px solid #E4DDD3',
            color: '#1D1D1D', fontWeight: 700, textDecoration: 'none',
          }}>
            My orders
          </Link>
        </div>
      </div>
    )
  }

  const grandTotal = orders.reduce((sum, o) => sum + (o.total || 0), 0)
  const subtotal = orders.reduce((sum, o) => sum + (o.subtotal || 0), 0)
  const deliveryTotal = orders.reduce((sum, o) => sum + (o.deliveryFee || 0), 0)
  const serviceTotal = orders.reduce((sum, o) => sum + (o.serviceFee || 0), 0)
  const first = orders[0] || {}
  const many = orders.length > 1
  const isBulk = first.deliveryType === 'BULK'

  const card = {
    backgroundColor: 'white',
    border: '1px solid rgba(0,0,0,0.07)',
    borderRadius: 14, padding: '20px 22px',
  }

  // Free Bank Transfer instructions + submission form
  if (status === 'bank_transfer') {
    return (
      <div style={{ minHeight: '100vh', backgroundColor: '#F7F4EF', fontFamily: 'Inter, sans-serif' }}>
        <Navbar />
        <div style={{ maxWidth: 620, margin: '0 auto', padding: isMobile ? '24px 16px 64px' : '40px 24px 72px' }}>
          <div style={{ textAlign: 'center', marginBottom: 24 }}>
            <div style={{
              width: 52, height: 52, borderRadius: '50%', backgroundColor: '#FFF3E4',
              display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 12px',
            }}>
              <Building2 size={24} color="#BE6B1A" />
            </div>
            <h1 style={{ fontSize: isMobile ? 24 : 30, fontWeight: 900, margin: '0 0 6px', letterSpacing: '-0.6px' }}>
              Complete Your Escrow Transfer
            </h1>
            <p style={{ fontSize: 13, color: '#7F766B', margin: 0, lineHeight: 1.6 }}>
              Zero gateway fees. Transfer <strong>₦{grandTotal.toLocaleString()}</strong> to the Buylence Escrow account below, then submit your sender name or reference.
            </p>
          </div>

          <div style={{ ...card, marginBottom: 16 }}>
            <div style={{
              backgroundColor: '#1A1A1A', color: 'white', borderRadius: 10, padding: '16px 18px', marginBottom: 16,
            }}>
              <p style={{ fontSize: 10, letterSpacing: '0.1em', color: 'rgba(255,255,255,0.6)', margin: '0 0 4px', fontWeight: 700 }}>
                AMOUNT TO TRANSFER
              </p>
              <p style={{ fontSize: 28, fontWeight: 900, color: '#FDBA74', margin: '0 0 12px' }}>
                ₦{grandTotal.toLocaleString()}
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
                  <span style={{ color: 'rgba(255,255,255,0.65)' }}>Bank</span>
                  <strong>{bankDetails?.bankName}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                  <span style={{ color: 'rgba(255,255,255,0.65)' }}>Account Number</span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    <strong style={{ fontFamily: 'monospace', fontSize: 15 }}>{bankDetails?.accountNumber}</strong>
                    <button
                      type="button"
                      onClick={copyAccount}
                      style={{
                        backgroundColor: 'rgba(255,255,255,0.14)', border: 'none', color: 'white',
                        borderRadius: 6, padding: '4px 8px', fontSize: 11, fontWeight: 700,
                        cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4,
                      }}
                    >
                      {copiedAcct ? <Check size={12} /> : <Copy size={12} />}
                      {copiedAcct ? 'Copied' : 'Copy'}
                    </button>
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
                  <span style={{ color: 'rgba(255,255,255,0.65)' }}>Account Name</span>
                  <strong>{bankDetails?.accountName}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
                  <span style={{ color: 'rgba(255,255,255,0.65)' }}>Narration / Ref</span>
                  <strong style={{ color: '#FDBA74' }}>{first.orderNumber}</strong>
                </div>
              </div>
            </div>

            <form onSubmit={handleSubmitTransfer}>
              <label style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', color: '#39332E', display: 'block', marginBottom: 6 }}>
                SENDER NAME / TRANSFER REFERENCE
              </label>
              <input
                type="text"
                value={transferNote}
                onChange={e => setTransferNote(e.target.value)}
                placeholder="e.g. Adewole Johnson — OPay Transfer"
                style={{
                  width: '100%', padding: '12px 14px', border: '1.5px solid #E4DDD3',
                  borderRadius: 9, fontSize: 13.5, outline: 'none', boxSizing: 'border-box',
                  fontFamily: 'Inter, sans-serif', marginBottom: 14,
                }}
              />
              <button
                type="submit"
                disabled={submittingTransfer}
                style={{
                  width: '100%', padding: '14px', borderRadius: 10, border: 'none',
                  backgroundColor: '#16A34A', color: 'white', fontWeight: 800, fontSize: 13.5,
                  cursor: submittingTransfer ? 'not-allowed' : 'pointer', fontFamily: 'Inter, sans-serif',
                }}
              >
                {submittingTransfer ? 'Submitting…' : 'I HAVE SENT THE TRANSFER →'}
              </button>
            </form>
          </div>
        </div>
        <Footer />
      </div>
    )
  }

  return (
    <div style={{
      minHeight: '100vh', backgroundColor: '#F7F4EF',
      display: 'flex', flexDirection: 'column', fontFamily: 'Inter, sans-serif',
    }}>
      <Navbar />

      <div style={{
        flex: 1, maxWidth: 760, margin: '0 auto', width: '100%',
        padding: isMobile ? '28px 16px 60px' : '48px 32px 64px',
      }}>
        {/* Success / Submitted header */}
        <div style={{ textAlign: 'center', marginBottom: isMobile ? 24 : 32 }}>
          <div style={{
            width: 54, height: 54, borderRadius: '50%',
            backgroundColor: status === 'transfer_submitted' ? '#2563EB' : '#16A34A',
            display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 14px',
          }}>
            {status === 'transfer_submitted' ? <Clock size={26} color="white" /> : <CheckCircle size={26} color="white" />}
          </div>
          <h1 style={{ fontSize: isMobile ? 26 : 34, fontWeight: 900, letterSpacing: '-0.8px', margin: '0 0 8px', color: '#1D1D1D' }}>
            {status === 'transfer_submitted'
              ? 'Transfer Submitted for Escrow!'
              : many ? 'Orders Confirmed!' : 'Order Confirmed!'}
          </h1>
          <p style={{ fontSize: 13, color: '#7F766B', lineHeight: 1.6, maxWidth: 440, margin: '0 auto' }}>
            {status === 'transfer_submitted'
              ? 'We are verifying your bank transfer. You will receive an in-app notification & email as soon as your funds enter Escrow and the vendor starts preparing.'
              : isBulk
                ? `Your Bulk Pickup order is secured in escrow. We'll notify you in-app & via email with your 6-digit pickup code when it reaches ${first.pickupPointName || first.deliveryHall}.`
                : 'Your Instant Delivery order is secured in escrow and the store is now preparing your items.'}
          </p>
        </div>

        {/* Order ID & total card */}
        <div style={{
          backgroundColor: '#1D1D1D', borderRadius: 12, padding: '16px 20px',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, gap: 12,
        }}>
          <div>
            <p style={{ fontSize: 10, color: 'rgba(255,255,255,0.5)', letterSpacing: '0.1em', margin: '0 0 4px' }}>
              {many ? `${orders.length} ORDERS` : 'ORDER ID'}
            </p>
            <p style={{ fontSize: isMobile ? 15 : 18, fontWeight: 900, color: 'white', margin: 0 }}>
              {many ? orders.map(o => o.orderNumber).join(' · ') : first.orderNumber}
            </p>
          </div>
          <div style={{ textAlign: 'right', flexShrink: 0 }}>
            <p style={{ fontSize: 10, color: 'rgba(255,255,255,0.5)', letterSpacing: '0.1em', margin: '0 0 4px' }}>
              {status === 'transfer_submitted' ? 'TRANSFER AMOUNT' : 'TOTAL PAID'}
            </p>
            <p style={{ fontSize: isMobile ? 16 : 18, fontWeight: 900, color: '#FDBA74', margin: 0 }}>
              ₦{grandTotal.toLocaleString()}
            </p>
          </div>
        </div>

        {/* Delivery card */}
        <div style={{ ...card, marginBottom: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
            {isBulk ? <Package size={16} color="#16A34A" /> : <Zap size={16} color="#BE6B1A" />}
            <h2 style={{ fontSize: 13, fontWeight: 800, margin: 0, color: '#1D1D1D' }}>
              {isBulk ? 'Bulk Delivery — Central Pickup Hub' : 'Instant Delivery Details'}
            </h2>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
            {[
              { label: isBulk ? 'Pickup Point' : 'Destination', value: first.pickupPointName || first.deliveryHall || '—' },
              ...(isBulk && first.pickupSlotLabel ? [{ label: 'Pickup Window', value: first.pickupSlotLabel }] : []),
              { label: isBulk ? 'Hub Address' : 'Details', value: first.deliveryRoom || '—' },
              { label: 'Recipient', value: first.recipientName || '—' },
            ].map(r => (
              <div key={r.label} style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
                <span style={{ fontSize: 12, color: '#9C9488', flexShrink: 0 }}>{r.label}</span>
                <span style={{ fontSize: 12, fontWeight: 600, textAlign: 'right' }}>{r.value}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Per-store cards */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 16 }}>
          {orders.map(order => (
            <div key={order.id} style={card}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginBottom: 12 }}>
                <div>
                  <p style={{ fontSize: 14, fontWeight: 800, margin: '0 0 2px' }}>{order.vendor?.storeName || 'Store'}</p>
                  <p style={{ fontSize: 11, color: '#9C9488', margin: 0 }}>{order.orderNumber}</p>
                </div>
                <Link to={`/orders/${order.id}`} style={{ fontSize: 11, fontWeight: 800, color: '#BE6B1A', textDecoration: 'none' }}>
                  TRACK →
                </Link>
              </div>
              {order.items.map(item => (
                <div key={item.id} style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={{ fontSize: 12.5, fontWeight: 700, margin: 0 }}>{item.name}</p>
                    <p style={{ fontSize: 10.5, color: '#8C8479', margin: 0 }}>
                      ₦{item.price.toLocaleString()} / {(item.unitLabel || 'piece').toLowerCase()} × {item.quantity}
                    </p>
                  </div>
                  <span style={{ fontSize: 12.5, fontWeight: 800 }}>₦{(item.price * item.quantity).toLocaleString()}</span>
                </div>
              ))}
            </div>
          ))}
        </div>

        {/* Summary */}
        <div style={card}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 7, marginBottom: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
              <span style={{ color: '#9C9488' }}>Items Subtotal</span>
              <span style={{ fontWeight: 600 }}>₦{subtotal.toLocaleString()}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
              <span style={{ color: '#9C9488' }}>{isBulk ? 'Bulk Hub Delivery' : 'Instant Delivery'}</span>
              <span style={{ fontWeight: 600 }}>₦{deliveryTotal.toLocaleString()}</span>
            </div>
            {serviceTotal > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                <span style={{ color: '#9C9488' }}>Platform Service Fee</span>
                <span style={{ fontWeight: 600 }}>₦{serviceTotal.toLocaleString()}</span>
              </div>
            )}
          </div>
          <div style={{
            borderTop: '1px solid rgba(0,0,0,0.06)', paddingTop: 10,
            display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14,
          }}>
            <span style={{ fontSize: 13, fontWeight: 800 }}>Total</span>
            <span style={{ fontSize: 20, fontWeight: 900, color: '#BE6B1A' }}>₦{grandTotal.toLocaleString()}</span>
          </div>

          <div style={{
            display: 'flex', gap: 8, alignItems: 'flex-start',
            backgroundColor: '#F0FDF4', border: '1px solid #BBF7D0',
            borderRadius: 8, padding: '10px 12px', marginBottom: 14,
          }}>
            <ShieldCheck size={14} color="#16A34A" style={{ flexShrink: 0, marginTop: 1 }} />
            <p style={{ fontSize: 11, color: '#166534', margin: 0, lineHeight: 1.6 }}>
              All updates &amp; verification codes are delivered free in-app and to your email.
            </p>
          </div>

          <button
            onClick={() => navigate('/orders')}
            style={{
              width: '100%', padding: '12px',
              background: 'linear-gradient(90deg, #9A662F 0%, #D09A5F 100%)',
              color: 'white', border: 'none', borderRadius: 8,
              fontWeight: 800, fontSize: 13, cursor: 'pointer', marginBottom: 8,
            }}
          >
            Track My Orders
          </button>
          <button
            onClick={() => navigate('/marketplace')}
            style={{
              width: '100%', padding: '10px', backgroundColor: 'transparent',
              color: '#7F766B', border: 'none', fontWeight: 600, fontSize: 12, cursor: 'pointer',
            }}
          >
            Continue Shopping
          </button>
        </div>
      </div>

      <Footer />
    </div>
  )
}
