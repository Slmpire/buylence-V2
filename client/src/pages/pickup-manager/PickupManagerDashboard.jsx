import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  MapPin, Package, KeyRound, CheckCircle2, Clock, RefreshCw, LogOut, Bell, Store,
} from 'lucide-react'
import CodeEntryModal from '../../components/orders/CodeEntryModal'
import NotificationDrawer from '../../components/common/NotificationDrawer'
import Logo from '../../components/common/Logo'
import useAuthStore from '../../store/authStore'
import useUnreadCount from '../../hooks/useUnreadCount'
import { useIsMobile } from '../../hooks/useWindowSize'
import api from '../../lib/axios'
import { toast } from '../../store/toastStore'

const SLOTS = [
  { id: '', label: 'All Batches' },
  { id: '08:00', label: '8:00 AM' },
  { id: '12:00', label: '12:00 PM' },
  { id: '15:00', label: '3:00 PM' },
  { id: '18:00', label: '6:00 PM' },
]

const STATUS_BADGE = {
  PLACED: { label: 'PLACED', color: '#6B7280', bg: '#F9FAFB', border: '#E5E7EB' },
  PREPARING: { label: 'VENDOR PREPARING', color: '#2563EB', bg: '#EFF6FF', border: '#BFDBFE' },
  READY_FOR_PICKUP: { label: 'INCOMING SHUTTLE', color: '#C2410C', bg: '#FFF7ED', border: '#FED7AA' },
  PICKED_UP: { label: 'INCOMING SHUTTLE', color: '#C2410C', bg: '#FFF7ED', border: '#FED7AA' },
  AT_PICKUP_POINT: { label: 'AT HUB · AWAITING BUYER', color: '#16A34A', bg: '#F0FDF4', border: '#BBF7D0' },
  DELIVERED_BY_RIDER: { label: 'HANDED OVER', color: '#7C3AED', bg: '#F5F3FF', border: '#DDD6FE' },
  CONFIRMED_BY_BUYER: { label: 'COMPLETED', color: '#166534', bg: '#DCFCE7', border: '#BBF7D0' },
}

export default function PickupManagerDashboard() {
  const { user, logout } = useAuthStore()
  const navigate = useNavigate()
  const isMobile = useIsMobile()
  const { unreadCount, setUnreadCount } = useUnreadCount()

  const [hub, setHub] = useState(user?.pickupManager?.pickupPoint || null)
  const [manager, setManager] = useState(user?.pickupManager || null)
  const [orders, setOrders] = useState([])
  const [slotFilter, setSlotFilter] = useState('')
  const [tab, setTab] = useState('active') // active | done
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState(null)
  const [verifyOrder, setVerifyOrder] = useState(null)
  const [showNotifs, setShowNotifs] = useState(false)

  useEffect(() => {
    fetchOrders()
  }, [slotFilter])

  async function fetchOrders() {
    setLoading(true)
    try {
      const res = await api.get('/pickup-points/manager/orders', {
        params: slotFilter ? { slot: slotFilter } : {},
      })
      setOrders(res.data.orders || [])
      if (res.data.pickupPoint) setHub(res.data.pickupPoint)
      if (res.data.manager) setManager(res.data.manager)
    } catch (err) {
      toast.error(err.response?.data?.error || 'Could not load bulk pickup orders.')
    } finally {
      setLoading(false)
    }
  }

  async function markArrived(orderId) {
    setBusyId(orderId)
    try {
      const res = await api.post(`/pickup-points/manager/orders/${orderId}/arrive`)
      toast.success(res.data.message || 'Order checked in at pickup hub.')
      await fetchOrders()
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to check in order.')
    } finally {
      setBusyId(null)
    }
  }

  async function submitBuyerCode(code) {
    try {
      const res = await api.post(`/pickup-points/manager/orders/${verifyOrder.id}/verify-pickup`, { code })
      toast.success(res.data.message || 'Pickup verified!')
      setVerifyOrder(null)
      await fetchOrders()
    } catch (err) {
      throw new Error(err.response?.data?.error || 'Invalid verification code.')
    }
  }

  const activeOrders = orders.filter(o => !['DELIVERED_BY_RIDER', 'CONFIRMED_BY_BUYER', 'CANCELLED'].includes(o.status))
  const completedOrders = orders.filter(o => ['DELIVERED_BY_RIDER', 'CONFIRMED_BY_BUYER'].includes(o.status))
  const atHubCount = activeOrders.filter(o => o.status === 'AT_PICKUP_POINT').length
  const incomingCount = activeOrders.length - atHubCount
  const shownList = tab === 'active' ? activeOrders : completedOrders

  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#F7F4EF', fontFamily: 'Inter, sans-serif' }}>
      {/* Top Bar */}
      <div style={{
        height: 56, padding: isMobile ? '0 16px' : '0 28px',
        backgroundColor: '#1A1A1A', color: 'white',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        position: 'sticky', top: 0, zIndex: 50,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Logo size={26} textSize={14} dark to="/pickup-manager/dashboard" />
          <span style={{
            fontSize: 9.5, fontWeight: 800, letterSpacing: '0.08em',
            backgroundColor: 'rgba(22, 163, 74, 0.22)', color: '#86EFAC',
            padding: '3px 8px', borderRadius: 4,
          }}>
            PICKUP MANAGER
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <button
            type="button"
            onClick={() => setShowNotifs(true)}
            aria-label="Notifications"
            style={{ position: 'relative', background: 'none', border: 'none', cursor: 'pointer', color: 'white', display: 'flex' }}
          >
            <Bell size={18} />
            {unreadCount > 0 && (
              <span style={{
                position: 'absolute', top: -6, right: -7,
                minWidth: 16, height: 16, borderRadius: 8,
                backgroundColor: '#DC2626', color: 'white',
                fontSize: 9, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}>
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={async () => { await logout(); navigate('/login') }}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 6,
              background: 'none', border: '1px solid rgba(255,255,255,0.18)',
              color: 'rgba(255,255,255,0.8)', padding: '6px 11px', borderRadius: 7,
              fontSize: 11, fontWeight: 700, cursor: 'pointer', fontFamily: 'Inter, sans-serif',
            }}
          >
            <LogOut size={12} /> Sign Out
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div style={{ maxWidth: 960, margin: '0 auto', padding: isMobile ? '20px 16px 64px' : '28px 24px 72px' }}>
        {/* Hub Banner */}
        <div style={{
          background: 'linear-gradient(135deg, #166534 0%, #15803D 100%)',
          color: 'white', borderRadius: 16, padding: isMobile ? '18px' : '24px 26px',
          marginBottom: 20, display: 'flex', justifyContent: 'space-between',
          alignItems: 'center', flexWrap: 'wrap', gap: 14,
        }}>
          <div>
            <p style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.12em', color: '#BBF7D0', margin: '0 0 4px' }}>
              ASSIGNED PICKUP POINT
            </p>
            <h1 style={{ fontSize: isMobile ? 20 : 26, fontWeight: 900, margin: '0 0 4px', letterSpacing: '-0.4px' }}>
              {hub?.name || (user?.role === 'ADMIN' ? 'All Bulk Pickup Hubs (Admin View)' : 'Central Pickup Point')}
            </h1>
            {hub?.address && (
              <p style={{ fontSize: 12.5, color: 'rgba(255,255,255,0.85)', margin: 0, display: 'flex', alignItems: 'center', gap: 5 }}>
                <MapPin size={13} /> {hub.address}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={fetchOrders}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 6,
              padding: '9px 14px', borderRadius: 9,
              border: '1px solid rgba(255,255,255,0.3)',
              backgroundColor: 'rgba(255,255,255,0.12)', color: 'white',
              fontSize: 12, fontWeight: 700, cursor: 'pointer', fontFamily: 'Inter, sans-serif',
            }}
          >
            <RefreshCw size={13} /> Refresh Batch
          </button>
        </div>

        {/* Stats */}
        <div style={{
          display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)',
          gap: 12, marginBottom: 20,
        }}>
          {[
            { label: 'INCOMING BATCH', value: incomingCount, color: '#C2410C' },
            { label: 'AT HUB · READY', value: atHubCount, color: '#16A34A' },
            { label: 'VERIFIED HANDOVERS', value: manager?.totalHandovers ?? completedOrders.length, color: '#1D1D1D' },
          ].map(s => (
            <div key={s.label} style={{
              backgroundColor: 'white', borderRadius: 12, padding: isMobile ? '12px' : '16px 18px',
              border: '1px solid rgba(0,0,0,0.07)',
            }}>
              <p style={{ fontSize: 9.5, fontWeight: 800, letterSpacing: '0.08em', color: '#9C9488', margin: '0 0 4px' }}>
                {s.label}
              </p>
              <p style={{ fontSize: isMobile ? 22 : 28, fontWeight: 900, color: s.color, margin: 0 }}>
                {s.value}
              </p>
            </div>
          ))}
        </div>

        {/* Batch time filter chips */}
        <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 6, marginBottom: 14 }}>
          {SLOTS.map(s => (
            <button
              key={s.id}
              type="button"
              onClick={() => setSlotFilter(s.id)}
              style={{
                padding: '7px 14px', borderRadius: 999,
                border: `1.5px solid ${slotFilter === s.id ? '#16A34A' : '#E4DDD3'}`,
                backgroundColor: slotFilter === s.id ? '#16A34A' : 'white',
                color: slotFilter === s.id ? 'white' : '#5A5550',
                fontSize: 12, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap',
                fontFamily: 'Inter, sans-serif', display: 'inline-flex', alignItems: 'center', gap: 5,
              }}
            >
              <Clock size={12} /> {s.label}
            </button>
          ))}
        </div>

        {/* Active vs Handed Over tabs */}
        <div style={{
          display: 'grid', gridTemplateColumns: '1fr 1fr',
          backgroundColor: '#EAE4DA', borderRadius: 10, padding: 4, marginBottom: 18,
        }}>
          {[
            { key: 'active', label: `Active Bulk Orders (${activeOrders.length})` },
            { key: 'done', label: `Handed Over (${completedOrders.length})` },
          ].map(t => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              style={{
                padding: '10px', borderRadius: 8, border: 'none',
                backgroundColor: tab === t.key ? 'white' : 'transparent',
                color: tab === t.key ? '#1D1D1D' : '#7F766B',
                fontWeight: tab === t.key ? 800 : 600, fontSize: 12.5,
                cursor: 'pointer', fontFamily: 'Inter, sans-serif',
              }}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Orders list */}
        {loading ? (
          <div style={{ textAlign: 'center', padding: '56px 0', color: '#9C9488', fontSize: 13 }}>
            Loading bulk batch orders…
          </div>
        ) : shownList.length === 0 ? (
          <div style={{
            backgroundColor: 'white', borderRadius: 14, padding: '48px 24px',
            textAlign: 'center', border: '1px solid rgba(0,0,0,0.07)',
          }}>
            <Package size={36} color="#C8B89A" style={{ marginBottom: 10 }} />
            <h3 style={{ fontSize: 16, fontWeight: 800, margin: '0 0 6px' }}>No bulk orders in this view</h3>
            <p style={{ fontSize: 13, color: '#7F766B', margin: 0 }}>
              Bulk pickup orders scheduled for this hub will appear here as vendors pack them.
            </p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {shownList.map(order => {
              const st = STATUS_BADGE[order.status] || STATUS_BADGE.PLACED
              const isBusy = busyId === order.id
              const canCheckIn = ['PREPARING', 'READY_FOR_PICKUP', 'PICKED_UP'].includes(order.status)
              const canVerify = ['AT_PICKUP_POINT', 'READY_FOR_PICKUP', 'PICKED_UP'].includes(order.status)

              return (
                <div key={order.id} style={{
                  backgroundColor: 'white', borderRadius: 14,
                  border: '1px solid rgba(0,0,0,0.08)', overflow: 'hidden',
                }}>
                  <div style={{
                    padding: '12px 16px', backgroundColor: '#FAF8F5',
                    borderBottom: '1px solid rgba(0,0,0,0.06)',
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8,
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: 13, fontWeight: 900, color: '#BE6B1A' }}>{order.orderNumber}</span>
                      <span style={{
                        fontSize: 9.5, fontWeight: 800, padding: '3px 8px', borderRadius: 5,
                        backgroundColor: st.bg, color: st.color, border: `1px solid ${st.border}`,
                      }}>
                        {st.label}
                      </span>
                      {order.pickupSlotLabel && (
                        <span style={{ fontSize: 11, fontWeight: 700, color: '#166534', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          <Clock size={11} /> {order.pickupSlotLabel}
                        </span>
                      )}
                    </div>
                    <span style={{ fontSize: 14, fontWeight: 900, color: '#1D1D1D' }}>
                      ₦{order.total?.toLocaleString()}
                    </span>
                  </div>

                  <div style={{ padding: '14px 16px' }}>
                    <div style={{
                      display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr',
                      gap: 10, marginBottom: 12, fontSize: 12,
                    }}>
                      <div>
                        <p style={{ fontSize: 10, fontWeight: 800, color: '#9C9488', margin: '0 0 2px' }}>BUYER</p>
                        <p style={{ fontWeight: 700, color: '#1D1D1D', margin: 0 }}>{order.recipientName}</p>
                        <p style={{ color: '#7F766B', margin: 0 }}>{order.recipientPhone}</p>
                      </div>
                      <div>
                        <p style={{ fontSize: 10, fontWeight: 800, color: '#9C9488', margin: '0 0 2px' }}>VENDOR</p>
                        <p style={{ fontWeight: 700, color: '#1D1D1D', margin: 0, display: 'flex', alignItems: 'center', gap: 4 }}>
                          <Store size={12} color="#BE6B1A" /> {order.vendor?.storeName || 'Store'}
                        </p>
                        <p style={{ color: '#7F766B', margin: 0 }}>{order.pickupPoint?.name || order.pickupPointName}</p>
                      </div>
                    </div>

                    <div style={{
                      backgroundColor: '#F7F4EF', borderRadius: 8, padding: '9px 12px', marginBottom: 12,
                      fontSize: 12, color: '#5A5550',
                    }}>
                      {order.items?.map((it, idx) => (
                        <span key={it.id}>
                          {idx > 0 ? ', ' : ''}{it.quantity}× {it.name}{it.unitLabel ? ` (${it.unitLabel})` : ''}
                        </span>
                      ))}
                    </div>

                    {tab === 'active' && (
                      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                        {canCheckIn && (
                          <button
                            type="button"
                            onClick={() => markArrived(order.id)}
                            disabled={isBusy}
                            style={{
                              flex: 1, minWidth: 180, padding: '11px 14px', borderRadius: 9,
                              border: 'none', backgroundColor: '#1D1D1D', color: 'white',
                              fontWeight: 800, fontSize: 12, cursor: isBusy ? 'not-allowed' : 'pointer',
                              display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                              fontFamily: 'Inter, sans-serif',
                            }}
                          >
                            <Package size={14} />
                            {isBusy ? 'Checking in…' : 'Mark Arrived at Pickup Point'}
                          </button>
                        )}
                        {canVerify && (
                          <button
                            type="button"
                            onClick={() => setVerifyOrder(order)}
                            disabled={isBusy}
                            style={{
                              flex: 1, minWidth: 180, padding: '11px 14px', borderRadius: 9,
                              border: 'none', background: 'linear-gradient(90deg, #166534 0%, #16A34A 100%)',
                              color: 'white', fontWeight: 800, fontSize: 12, cursor: 'pointer',
                              display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                              fontFamily: 'Inter, sans-serif',
                            }}
                          >
                            <KeyRound size={14} />
                            Verify Buyer Pickup Code
                          </button>
                        )}
                      </div>
                    )}

                    {tab === 'done' && (
                      <div style={{
                        display: 'flex', alignItems: 'center', gap: 6,
                        fontSize: 12, fontWeight: 700, color: '#166534',
                      }}>
                        <CheckCircle2 size={14} /> Pickup verified &amp; handed over to buyer
                      </div>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      <CodeEntryModal
        open={!!verifyOrder}
        title="Verify Buyer's 6-Digit Pickup Code"
        subtitle={`Ask ${verifyOrder?.recipientName || 'the buyer'} for the 6-digit pickup code shown on their Buylence order page or email before handing over order ${verifyOrder?.orderNumber || ''}.`}
        onSubmit={submitBuyerCode}
        onClose={() => setVerifyOrder(null)}
      />

      <NotificationDrawer
        isOpen={showNotifs}
        onClose={() => setShowNotifs(false)}
        onNotificationChange={setUnreadCount}
      />
    </div>
  )
}
