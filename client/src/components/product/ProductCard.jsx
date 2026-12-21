import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { MapPin, Zap, Plus, Check } from 'lucide-react'
import useCartStore from '../../store/cartStore'
import useAuthStore from '../../store/authStore'
import { useIsMobile } from '../../hooks/useWindowSize'
import { getShownUnit, getUnitLabel } from '../../lib/pricing'
import ProductExplorer from './ProductExplorer'
import DealCountdown from './DealCountdown'

const FALLBACK_IMG =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300">
      <rect width="100%" height="100%" fill="#F0D9C0"/>
      <text x="50%" y="50%" font-family="Arial" font-size="18" fill="#BE864B"
            text-anchor="middle" dominant-baseline="middle">No image yet</text>
    </svg>`
  )

export default function ProductCard({ product, onSelectProduct }) {
  const navigate = useNavigate()
  const addItem = useCartStore(s => s.addItem)
  const setBuyNowItem = useCartStore(s => s.setBuyNowItem)
  const isLoggedIn = useAuthStore(s => s.isLoggedIn)
  const isMobile = useIsMobile()
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [added, setAdded] = useState(false)

  if (!product) return null

  const units = Array.isArray(product.units) && product.units.length > 0 ? product.units : null
  const shownUnit = getShownUnit(product)
  const dealUnit = shownUnit?.onDeal ? shownUnit : null

  const price = shownUnit ? shownUnit.price : product.price
  const comparePrice = shownUnit ? shownUnit.comparePrice : product.comparePrice
  const unitName = getUnitLabel(product, shownUnit)

  const soldOut = units
    ? units.every(u => u.stock <= 0)
    : typeof product.stock === 'number' && product.stock <= 0

  const image = product.img || product.images?.[0] || FALLBACK_IMG

  const tag = units
    ? (units.length === 1
        ? `Sold per ${units[0].label.toLowerCase()}`
        : units.slice(0, 2).map(u => u.label).join(' · ') + (units.length > 2 ? ` +${units.length - 2}` : ''))
    : (product.unit || product.tag || `Per ${unitName.toLowerCase()}`)

  const percentOff = comparePrice && comparePrice > price
    ? Math.round((1 - price / comparePrice) * 100)
    : null

  const badge = product.sellers
    ? `${product.sellers} SELLERS`
    : dealUnit
      ? `🔥 ${percentOff}% OFF`
      : percentOff
        ? `${percentOff}% OFF`
        : null

  const places = Array.isArray(product.availableHalls) ? product.availableHalls : []
  const locationText = places.length === 0
    ? 'All campus areas'
    : places.length === 1
      ? places[0]
      : `${places.length} areas`

  function handleCardClick() {
    if (onSelectProduct) onSelectProduct(product)
    else setIsModalOpen(true)
  }

  function handleQuickAdd(e) {
    e.stopPropagation()
    if (soldOut) return
    if (units && units.length > 1) {
      handleCardClick()
      return
    }
    addItem(product, 1, shownUnit)
    setAdded(true)
    setTimeout(() => setAdded(false), 1200)
  }

  function handleBuyNow(e) {
    e.stopPropagation()
    if (soldOut) return
    if (units && units.length > 1) {
      handleCardClick()
      return
    }
    setBuyNowItem(product, 1, shownUnit)
    if (!isLoggedIn) {
      navigate('/login?redirect=' + encodeURIComponent('/checkout?mode=buynow'))
      return
    }
    navigate('/checkout?mode=buynow')
  }

  return (
    <>
      <div
        onClick={handleCardClick}
        style={{
          backgroundColor: 'white',
          borderRadius: 'var(--radius-lg, 14px)',
          overflow: 'hidden',
          cursor: 'pointer',
          transition: 'transform 0.16s ease, box-shadow 0.16s ease',
          border: `1px solid ${dealUnit ? '#FDBA74' : 'rgba(0,0,0,0.07)'}`,
          display: 'flex',
          flexDirection: 'column',
          height: '100%',
        }}
        onMouseEnter={e => {
          e.currentTarget.style.transform = 'translateY(-3px)'
          e.currentTarget.style.boxShadow = '0 10px 26px rgba(0,0,0,0.08)'
        }}
        onMouseLeave={e => {
          e.currentTarget.style.transform = 'translateY(0)'
          e.currentTarget.style.boxShadow = 'none'
        }}
      >
        {/* Image */}
        <div style={{ position: 'relative', overflow: 'hidden', backgroundColor: '#F0EDE8' }}>
          <img
            src={image}
            alt={product.name}
            referrerPolicy="no-referrer"
            style={{
              width: '100%',
              height: isMobile ? 136 : 182,
              objectFit: 'cover',
              display: 'block',
              opacity: soldOut ? 0.55 : 1,
            }}
            onError={e => {
              e.currentTarget.onerror = null
              e.currentTarget.src = FALLBACK_IMG
            }}
          />

          {soldOut ? (
            <span style={{
              position: 'absolute', top: 8, left: 8,
              backgroundColor: '#DC2626', color: 'white',
              fontSize: isMobile ? 9 : 10, fontWeight: 800,
              letterSpacing: '0.06em', padding: '3px 8px', borderRadius: 20,
            }}>
              SOLD OUT
            </span>
          ) : badge && (
            <span style={{
              position: 'absolute', top: 8, left: 8,
              backgroundColor: dealUnit ? '#C2410C' : 'rgba(26,26,26,0.82)',
              color: 'white',
              fontSize: isMobile ? 9 : 10,
              fontWeight: 800, letterSpacing: '0.04em',
              padding: '3px 8px',
              borderRadius: 20,
            }}>
              {badge}
            </span>
          )}

          {!soldOut && !dealUnit && comparePrice && comparePrice > price && (
            <span style={{
              position: 'absolute', top: 8, right: 8,
              backgroundColor: '#BE6B1A', color: 'white',
              fontSize: isMobile ? 9 : 10, fontWeight: 800, letterSpacing: '0.06em',
              padding: '3px 7px', borderRadius: 4,
            }}>
              SALE
            </span>
          )}
        </div>

        {/* Body */}
        <div style={{
          padding: isMobile ? '10px 10px 12px' : '12px 14px 14px',
          display: 'flex',
          flexDirection: 'column',
          flex: 1,
          gap: 6,
        }}>
          {/* Top metadata row: unit tag + clean MapPin location badge */}
          <div style={{
            display: 'flex', alignItems: 'center',
            justifyContent: 'space-between', gap: 6,
          }}>
            <p style={{
              fontSize: isMobile ? 9.5 : 10.5,
              color: '#8C8479',
              letterSpacing: '0.05em',
              fontWeight: 700,
              whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
              margin: 0,
            }}>
              {tag.toUpperCase()}
            </p>
            <span style={{
              display: 'inline-flex', alignItems: 'center', gap: 3,
              fontSize: isMobile ? 9.5 : 10.5,
              color: '#9A5B1A',
              fontWeight: 700,
              backgroundColor: '#FAF4EB',
              padding: '2px 6px',
              borderRadius: 5,
              whiteSpace: 'nowrap',
              flexShrink: 0,
            }}>
              <MapPin size={10} strokeWidth={2.4} />
              {locationText}
            </span>
          </div>

          {/* Product Name */}
          <p style={{
            fontSize: isMobile ? 12.5 : 14,
            fontWeight: 800, letterSpacing: '-0.2px',
            margin: 0,
            lineHeight: 1.3,
            display: '-webkit-box',
            WebkitLineClamp: 2,
            WebkitBoxOrient: 'vertical',
            overflow: 'hidden',
            color: '#1D1D1D',
          }}>
            {product.name}
          </p>

          {/* Concise description */}
          {product.description && !isMobile && (
            <p style={{
              fontSize: 11,
              color: '#8A8177',
              margin: 0,
              lineHeight: 1.4,
              display: '-webkit-box',
              WebkitLineClamp: 1,
              WebkitBoxOrient: 'vertical',
              overflow: 'hidden',
            }}>
              {product.description}
            </p>
          )}

          {/* Price + explicit unit description */}
          <div style={{ marginTop: 'auto', paddingTop: 4 }}>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 5, flexWrap: 'wrap' }}>
              <span style={{
                fontSize: isMobile ? 15 : 17,
                fontWeight: 900,
                color: dealUnit ? '#C2410C' : '#BE6B1A',
              }}>
                ₦{Number(price || 0).toLocaleString()}
              </span>
              <span style={{ fontSize: isMobile ? 10 : 11, color: '#7F766B', fontWeight: 600 }}>
                / {unitName.toLowerCase()}
              </span>
              {comparePrice && comparePrice > price && (
                <span style={{
                  fontSize: 10.5, color: '#A39B90',
                  textDecoration: 'line-through',
                }}>
                  ₦{Number(comparePrice).toLocaleString()}
                </span>
              )}
            </div>

            {dealUnit?.dealEndsAt && (
              <div style={{ marginTop: 4 }}>
                <DealCountdown endsAt={dealUnit.dealEndsAt} />
              </div>
            )}

            {units && units.length > 1 && (
              <p style={{ fontSize: 10, color: '#BE6B1A', fontWeight: 700, margin: '2px 0 0' }}>
                {units.length} sizes / units available
              </p>
            )}
          </div>

          {/* Action buttons: Buy Now + Add to Cart */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: isMobile ? 6 : 8,
            marginTop: 4,
          }}>
            <button
              type="button"
              onClick={handleBuyNow}
              disabled={soldOut}
              style={{
                flex: 1,
                padding: isMobile ? '8px 8px' : '9px 12px',
                borderRadius: 9,
                border: 'none',
                backgroundColor: soldOut ? '#DCD6CD' : '#BE6B1A',
                color: 'white',
                fontWeight: 800,
                fontSize: isMobile ? 10.5 : 11.5,
                letterSpacing: '0.03em',
                cursor: soldOut ? 'not-allowed' : 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 4,
                fontFamily: 'Inter, sans-serif',
                transition: 'background-color 0.15s',
              }}
              onMouseEnter={e => { if (!soldOut) e.currentTarget.style.backgroundColor = '#9A5412' }}
              onMouseLeave={e => { if (!soldOut) e.currentTarget.style.backgroundColor = '#BE6B1A' }}
            >
              <Zap size={isMobile ? 11 : 12} fill="currentColor" />
              {soldOut ? 'Sold Out' : 'Buy Now'}
            </button>

            <button
              type="button"
              onClick={handleQuickAdd}
              disabled={soldOut}
              title={added ? 'Added to cart' : 'Add to cart'}
              aria-label={`Add ${product.name} to cart`}
              style={{
                width: isMobile ? 32 : 36,
                height: isMobile ? 32 : 36,
                borderRadius: 9,
                backgroundColor: soldOut ? '#E5E0D8' : added ? '#16A34A' : '#1D1D1D',
                color: 'white',
                border: 'none',
                cursor: soldOut ? 'not-allowed' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
                transition: 'all 0.18s ease',
              }}
              onMouseEnter={e => { if (!added && !soldOut) e.currentTarget.style.backgroundColor = '#3A3A3A' }}
              onMouseLeave={e => { if (!added && !soldOut) e.currentTarget.style.backgroundColor = '#1D1D1D' }}
            >
              {added ? <Check size={15} strokeWidth={2.8} /> : <Plus size={16} strokeWidth={2.4} />}
            </button>
          </div>
        </div>
      </div>

      {!onSelectProduct && (
        <ProductExplorer
          product={product}
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
        />
      )}
    </>
  )
}
