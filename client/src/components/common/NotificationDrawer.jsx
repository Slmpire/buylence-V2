import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  X, CheckCheck, Trash2, Bell, Package, Info, Tag,
  ExternalLink, ShieldAlert, Wallet, Sparkles,
} from 'lucide-react'
import useAuthStore from '../../store/authStore'
import api from '../../lib/axios'

const TYPE_META = {
  ORDER:    { Icon: Package,     color: '#BE6B1A', bg: '#FFF3E4', label: 'ORDER' },
  PAYMENT:  { Icon: Wallet,      color: '#16A34A', bg: '#DCFCE7', label: 'ESCROW & PAY' },
  SECURITY: { Icon: ShieldAlert, color: '#2563EB', bg: '#DBEAFE', label: 'SECURITY' },
  PROMO:    { Icon: Tag,         color: '#C2410C', bg: '#FFEDD5', label: 'FLASH DEAL' },
  INFO:     { Icon: Sparkles,    color: '#7C3AED', bg: '#F3E8FF', label: 'UPDATE' },
}

export default function NotificationDrawer({ isOpen, onClose, onNotificationChange }) {
  const [notifications, setNotifications] = useState([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState('all')
  const { isLoggedIn } = useAuthStore()
  const navigate = useNavigate()

  useEffect(() => {
    if (isOpen && isLoggedIn) {
      fetchNotifications()
    }
  }, [isOpen, isLoggedIn])

  async function fetchNotifications() {
    setLoading(true)
    try {
      const res = await api.get('/notifications', { silent: true })
      setNotifications(res.data.notifications || [])
      if (onNotificationChange) onNotificationChange(res.data.unreadCount || 0)
    } catch (err) {
      console.error('Error fetching notifications:', err)
    } finally {
      setLoading(false)
    }
  }

  async function markAsRead(id) {
    try {
      const url = id === 'all' ? '/notifications/read-all' : `/notifications/${id}/read`
      await api.patch(url, null, { silent: true })

      const next = id === 'all'
        ? notifications.map(n => ({ ...n, read: true }))
        : notifications.map(n => (n.id === id ? { ...n, read: true } : n))

      setNotifications(next)
      if (onNotificationChange) onNotificationChange(next.filter(n => !n.read).length)
    } catch (err) {
      console.error('Error marking notification read:', err)
    }
  }

  async function deleteNotification(id, e) {
    e.stopPropagation()
    try {
      await api.delete(`/notifications/${id}`, { silent: true })
      const next = notifications.filter(n => n.id !== id)
      setNotifications(next)
      if (onNotificationChange) onNotificationChange(next.filter(n => !n.read).length)
    } catch (err) {
      console.error('Error deleting notification:', err)
    }
  }

  function handleNotificationClick(item) {
    if (!item.read) markAsRead(item.id)
    if (item.link) {
      onClose()
      navigate(item.link)
    }
  }

  function formatTime(dateStr) {
    const date = new Date(dateStr)
    const now = new Date()
    const diffSec = Math.floor((now - date) / 1000)

    if (diffSec < 60) return 'Just now'
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`
    if (diffSec < 604800) return `${Math.floor(diffSec / 86400)}d ago`
    return date.toLocaleDateString('en-NG', { day: 'numeric', month: 'short' })
  }

  if (!isOpen) return null

  const filtered = filter === 'unread' ? notifications.filter(n => !n.read) : notifications
  const unreadTotal = notifications.filter(n => !n.read).length

  return (
    <>
      <div
        onClick={onClose}
        style={{
          position: 'fixed', inset: 0,
          backgroundColor: 'rgba(18, 16, 14, 0.48)',
          backdropFilter: 'blur(3px)',
          zIndex: 998,
        }}
      />

      <div
        style={{
          position: 'fixed',
          top: 0, right: 0, bottom: 0,
          width: '100%', maxWidth: 420,
          backgroundColor: '#FAF8F5',
          boxShadow: '-12px 0 40px rgba(0, 0, 0, 0.18)',
          zIndex: 999,
          display: 'flex', flexDirection: 'column',
          fontFamily: 'Inter, sans-serif',
          animation: 'slideInNotif 0.22s cubic-bezier(0.16, 1, 0.3, 1)',
        }}
      >
        <style>{`
          @keyframes slideInNotif {
            from { transform: translateX(100%); }
            to { transform: translateX(0); }
          }
        `}</style>

        {/* Sleek Dark Header */}
        <div style={{
          padding: '18px 20px',
          backgroundColor: '#161614',
          color: 'white',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          borderBottom: '2px solid #BE6B1A',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{
              width: 34, height: 34, borderRadius: 10,
              backgroundColor: 'rgba(217,155,82,0.18)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <Bell size={18} color="#F2C58E" />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <h2 style={{ fontSize: 15.5, fontWeight: 900, margin: 0, color: 'white', letterSpacing: '-0.2px' }}>
                  Notifications
                </h2>
                {unreadTotal > 0 && (
                  <span style={{
                    backgroundColor: '#BE6B1A', color: 'white',
                    fontSize: 10, fontWeight: 800,
                    padding: '2px 8px', borderRadius: 999,
                  }}>
                    {unreadTotal} new
                  </span>
                )}
              </div>
              <p style={{ fontSize: 11, color: '#A39B90', margin: '1px 0 0' }}>
                In-app &amp; email alerts synced live
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            aria-label="Close notifications"
            style={{
              background: 'rgba(255,255,255,0.1)', border: 'none', cursor: 'pointer',
              color: 'white', width: 32, height: 32, display: 'flex',
              alignItems: 'center', justifyContent: 'center', borderRadius: '50%',
            }}
          >
            <X size={17} />
          </button>
        </div>

        {/* Filter & Actions Bar */}
        <div style={{
          padding: '10px 16px',
          borderBottom: '1px solid #EAE3D9',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          backgroundColor: '#FFFFFF',
        }}>
          <div style={{ display: 'flex', gap: 6 }}>
            {[
              { key: 'all', label: `All (${notifications.length})` },
              { key: 'unread', label: `Unread (${unreadTotal})` },
            ].map(tab => (
              <button
                key={tab.key}
                onClick={() => setFilter(tab.key)}
                style={{
                  background: filter === tab.key ? '#161614' : '#F3EFE9',
                  border: 'none',
                  borderRadius: 999,
                  padding: '6px 12px',
                  fontSize: 11.5, fontWeight: 700,
                  color: filter === tab.key ? 'white' : '#6E665C',
                  cursor: 'pointer',
                  fontFamily: 'Inter, sans-serif',
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {unreadTotal > 0 && (
            <button
              onClick={() => markAsRead('all')}
              style={{
                background: 'none', border: 'none',
                color: '#BE6B1A', fontSize: 11.5, fontWeight: 800,
                cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4,
                padding: 0, fontFamily: 'Inter, sans-serif',
              }}
            >
              <CheckCheck size={14} /> Mark all read
            </button>
          )}
        </div>

        {/* Notification List */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '14px 16px 24px' }}>
          {loading ? (
            <div style={{ padding: 48, textAlign: 'center', color: '#8C8479', fontSize: 13 }}>
              Loading notifications…
            </div>
          ) : filtered.length === 0 ? (
            <div style={{ padding: '60px 20px', textAlign: 'center' }}>
              <div style={{
                width: 54, height: 54, borderRadius: 16,
                backgroundColor: '#EFEAE2', color: '#BE6B1A',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                margin: '0 auto 14px',
              }}>
                <Bell size={24} />
              </div>
              <p style={{ fontSize: 15, fontWeight: 800, margin: '0 0 4px', color: '#1A1A1A' }}>
                {filter === 'unread' ? 'All caught up!' : 'No notifications yet'}
              </p>
              <p style={{ fontSize: 12.5, color: '#8C8479', margin: 0, lineHeight: 1.5 }}>
                {filter === 'unread'
                  ? 'You have read all your notifications.'
                  : 'Order updates, 6-digit verification codes, and security alerts appear here.'}
              </p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {filtered.map(item => {
                const meta = TYPE_META[item.type] || { Icon: Info, color: '#2563EB', bg: '#DBEAFE', label: 'INFO' }
                const Icon = meta.Icon
                return (
                  <div
                    key={item.id}
                    onClick={() => handleNotificationClick(item)}
                    style={{
                      padding: '14px 14px 14px 16px',
                      borderRadius: 14,
                      backgroundColor: '#FFFFFF',
                      border: item.read ? '1px solid #EAE3D9' : '1.5px solid #F0D9C0',
                      borderLeft: item.read ? '1px solid #EAE3D9' : `4px solid ${meta.color}`,
                      boxShadow: item.read ? 'none' : '0 4px 14px rgba(190,107,26,0.08)',
                      cursor: 'pointer',
                      position: 'relative',
                      transition: 'all 0.15s',
                      display: 'flex', gap: 12, alignItems: 'flex-start',
                    }}
                  >
                    <div style={{
                      width: 38, height: 38, borderRadius: 12,
                      backgroundColor: meta.bg,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      flexShrink: 0, marginTop: 2,
                    }}>
                      <Icon size={18} color={meta.color} />
                    </div>

                    <div style={{ flex: 1, minWidth: 0, paddingRight: 18 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4, flexWrap: 'wrap' }}>
                        <span style={{
                          fontSize: 9, fontWeight: 800, letterSpacing: '0.08em',
                          padding: '2px 7px', borderRadius: 999,
                          backgroundColor: meta.bg, color: meta.color,
                        }}>
                          {meta.label}
                        </span>
                        <span style={{ fontSize: 10.5, color: '#9C9488', fontWeight: 600 }}>
                          {formatTime(item.createdAt)}
                        </span>
                        {!item.read && (
                          <span style={{
                            width: 7, height: 7, borderRadius: '50%',
                            backgroundColor: '#BE6B1A', marginLeft: 'auto',
                          }} />
                        )}
                      </div>

                      <h4 style={{
                        fontSize: 13.5, fontWeight: item.read ? 700 : 800,
                        margin: '0 0 4px', color: '#161614', lineHeight: 1.3,
                      }}>
                        {item.title}
                      </h4>
                      <p style={{ fontSize: 12.5, color: '#5A5550', margin: '0 0 8px', lineHeight: 1.5 }}>
                        {item.message}
                      </p>

                      {item.link && (
                        <span style={{
                          fontSize: 11.5, color: '#BE6B1A', fontWeight: 800,
                          display: 'inline-flex', alignItems: 'center', gap: 4,
                        }}>
                          Open details <ExternalLink size={11} />
                        </span>
                      )}
                    </div>

                    <button
                      onClick={e => deleteNotification(item.id, e)}
                      title="Delete notification"
                      aria-label="Delete notification"
                      style={{
                        position: 'absolute', top: 12, right: 10,
                        background: 'none', border: 'none',
                        color: '#C5BEB4', cursor: 'pointer', padding: 4,
                        display: 'flex',
                      }}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </>
  )
}
