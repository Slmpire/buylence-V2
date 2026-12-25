import { useState, useEffect, useRef } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowRight, ShieldCheck, Truck, MapPin, ChevronLeft, ChevronRight,
  Package, Zap, X, Sparkles,
} from 'lucide-react'
import Navbar from '../components/common/Navbar'
import Footer from '../components/common/Footer'
import LocationPicker from '../components/common/LocationPicker'
import { useIsMobile, useIsTablet } from '../hooks/useWindowSize'
import useAuthStore from '../store/authStore'
import useDeliveryLocation from '../store/deliveryLocationStore'
import ProductCard from '../components/product/ProductCard'
import api from '../lib/axios'

const HERO_IMAGES = [
  'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=1920&q=95',
  '/vegetables.jpg',
  'https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=1920&q=95',
  'https://images.unsplash.com/photo-1534482421-64566f976cfa?auto=format&fit=crop&w=1920&q=95',
  'https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=1920&q=95',
]

// Visual icons & thumbnails for Chowdeck-style category chips
const CATEGORY_META = {
  'Grains & Cereals': { icon: '🌾', short: 'Grains', img: 'https://images.unsplash.com/photo-1586201375761-83865001e31c?auto=format&fit=crop&w=300&q=80' },
  'Proteins & Meat': { icon: '🥩', short: 'Proteins', img: 'https://images.unsplash.com/photo-1615141982883-c7ad0e69fd62?auto=format&fit=crop&w=300&q=80' },
  'Tubers & Roots': { icon: '🍠', short: 'Tubers', img: 'https://images.unsplash.com/photo-1590868309235-ea34bed7bd7f?auto=format&fit=crop&w=300&q=80' },
  'Oils & Spices': { icon: '🫒', short: 'Oils & Spices', img: 'https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5?auto=format&fit=crop&w=300&q=80' },
  'Pepper & Vegetables': { icon: '🥬', short: 'Vegetables', img: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=300&q=80' },
  'Snacks & Beverages': { icon: '🥐', short: 'Snacks', img: 'https://images.unsplash.com/photo-1555507036-ab1f4038808a?auto=format&fit=crop&w=300&q=80' },
  'Bread & Bakery': { icon: '🍞', short: 'Bakery', img: 'https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=300&q=80' },
  'Beverages & Drinks': { icon: '🧃', short: 'Drinks', img: 'https://images.unsplash.com/photo-1600271886742-f049cd451bba?auto=format&fit=crop&w=300&q=80' },
  'Noodles & Pasta': { icon: '🍜', short: 'Noodles', img: 'https://images.unsplash.com/photo-1608897013039-887f21d8c804?auto=format&fit=crop&w=300&q=80' },
  'Rice & Beans': { icon: '🍚', short: 'Rice & Beans', img: 'https://images.unsplash.com/photo-1536304993881-ff86e0c9b516?auto=format&fit=crop&w=300&q=80' },
  'Dairy & Eggs': { icon: '🥚', short: 'Dairy & Eggs', img: 'https://images.unsplash.com/photo-1582722872445-44dc5f7e3c8f?auto=format&fit=crop&w=300&q=80' },
  'Frozen Foods': { icon: '🧊', short: 'Frozen', img: 'https://images.unsplash.com/photo-1587593810167-a84920ea0781?auto=format&fit=crop&w=300&q=80' },
  'Fruits': { icon: '🍌', short: 'Fruits', img: 'https://images.unsplash.com/photo-1528825871115-3581a5387919?auto=format&fit=crop&w=300&q=80' },
  'Packed Foodstuff & Staples': { icon: '🧺', short: 'Staples' },
  'Condiments & Seasonings': { icon: '🧂', short: 'Seasonings' },
  'Home Essentials': { icon: '🏠', short: 'Home' },
  'Toiletries': { icon: '🧴', short: 'Toiletries' },
  'Laundry & Cleaning': { icon: '🫧', short: 'Laundry' },
  'Stationery & Books': { icon: '📚', short: 'Stationery' },
  'Kitchen Utensils': { icon: '🍳', short: 'Kitchen' },
}

const FEATURES = [
  {
    icon: <Zap size={19} />,
    title: 'Instant Delivery',
    desc: 'Direct rider delivery to your hall gate or off-campus address with distance-based fair pricing.',
  },
  {
    icon: <Package size={19} />,
    title: 'Bulk Pickup Hubs',
    desc: 'Save up to 60% with scheduled 8am, 12pm, 3pm & 6pm drops at campus hubs & Mayfair.',
  },
  {
    icon: <ShieldCheck size={19} />,
    title: 'Escrow Security',
    desc: 'Funds stay safe in escrow until your 6-digit code is verified and you confirm receipt.',
  },
]

function CategoryShelf({ section, isMobile }) {
  const rowRef = useRef(null)
  const meta = CATEGORY_META[section.category] || { icon: '🛒', short: section.category }

  function scrollByDir(dir) {
    if (!rowRef.current) return
    rowRef.current.scrollBy({ left: dir * 560, behavior: 'smooth' })
  }

  return (
    <div id={`cat-${section.category.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`} style={{ marginBottom: isMobile ? 28 : 40 }}>
      {/* Shelf Header */}
      <div style={{
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        marginBottom: isMobile ? 12 : 16, gap: 12,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{
            width: isMobile ? 34 : 40, height: isMobile ? 34 : 40,
            borderRadius: 12, backgroundColor: 'white',
            border: '1px solid #EAE3D9',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: isMobile ? 17 : 20, flexShrink: 0,
            boxShadow: '0 2px 6px rgba(0,0,0,0.03)',
          }}>
            {meta.icon}
          </div>
          <div>
            <h2 style={{
              fontSize: isMobile ? 16 : 21, fontWeight: 900,
              letterSpacing: '-0.4px', margin: 0, color: '#1A1A1A',
            }}>
              {section.category}
            </h2>
            <p style={{ fontSize: 11, color: '#8C8479', margin: '1px 0 0', fontWeight: 600 }}>
              {section.count} item{section.count === 1 ? '' : 's'} available
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {!isMobile && section.products.length > 4 && (
            <div style={{ display: 'flex', gap: 6, marginRight: 6 }}>
              <button
                type="button"
                onClick={() => scrollByDir(-1)}
                aria-label={`Scroll ${section.category} left`}
                style={arrowBtn}
              >
                <ChevronLeft size={16} />
              </button>
              <button
                type="button"
                onClick={() => scrollByDir(1)}
                aria-label={`Scroll ${section.category} right`}
                style={arrowBtn}
              >
                <ChevronRight size={16} />
              </button>
            </div>
          )}
          <Link
            to={`/marketplace?category=${encodeURIComponent(section.category)}`}
            style={{
              fontSize: 12, fontWeight: 800, color: '#BE6B1A',
              textDecoration: 'none', display: 'inline-flex',
              alignItems: 'center', gap: 4, whiteSpace: 'nowrap',
            }}
          >
            See all <ArrowRight size={13} />
          </Link>
        </div>
      </div>

      {/* Horizontal scrollable product strip (Chowdeck style) */}
      <div
        ref={rowRef}
        style={{
          display: 'flex',
          gap: isMobile ? 10 : 16,
          overflowX: 'auto',
          scrollSnapType: 'x proximity',
          scrollbarWidth: 'none',
          paddingBottom: 6,
          WebkitOverflowScrolling: 'touch',
        }}
      >
        {section.products.map(p => (
          <div
            key={p.id}
            style={{
              flex: `0 0 ${isMobile ? '176px' : '256px'}`,
              scrollSnapAlign: 'start',
            }}
          >
            <ProductCard product={p} />
          </div>
        ))}
      </div>
    </div>
  )
}

export default function Home() {
  const navigate = useNavigate()
  const isMobile = useIsMobile()
  const isTablet = useIsTablet()
  const { user } = useAuthStore()
  const deliveryLoc = useDeliveryLocation(s => s.location)
  const setDeliveryLoc = useDeliveryLocation(s => s.setLocation)

  const [heroIdx, setHeroIdx] = useState(0)
  const [heroOpacity, setHeroOpacity] = useState(1)
  const [sections, setSections] = useState([])
  const [selectedCategory, setSelectedCategory] = useState('ALL')
  const [catalogLoading, setCatalogLoading] = useState(true)
  const [showLocationModal, setShowLocationModal] = useState(false)
  const catalogRef = useRef(null)

  const cols = isMobile ? 2 : isTablet ? 3 : 4

  useEffect(() => {
    let alive = true
    setCatalogLoading(true)

    api.get('/products/by-category?perCategory=14', { silent: true })
      .then(res => {
        if (!alive) return
        setSections(res.data.sections || [])
      })
      .catch(async () => {
        // Fallback if older server endpoint is running
        try {
          const res = await api.get('/products?limit=60', { silent: true })
          if (!alive) return
          const map = new Map()
          for (const p of res.data.products || []) {
            const cat = p.category || 'Marketplace'
            if (!map.has(cat)) map.set(cat, { category: cat, count: 0, products: [] })
            const entry = map.get(cat)
            entry.count += 1
            entry.products.push(p)
          }
          setSections([...map.values()].sort((a, b) => b.count - a.count))
        } catch {
          if (alive) setSections([])
        }
      })
      .finally(() => {
        if (alive) setCatalogLoading(false)
      })

    return () => { alive = false }
  }, [])

  useEffect(() => {
    HERO_IMAGES.forEach(src => {
      const img = new Image()
      img.src = src
    })
    const interval = setInterval(() => {
      setHeroOpacity(0)
      setTimeout(() => {
        setHeroIdx(i => (i + 1) % HERO_IMAGES.length)
        setHeroOpacity(1)
      }, 350)
    }, 5500)
    return () => clearInterval(interval)
  }, [])

  function handlePickCategory(cat) {
    setSelectedCategory(cat)
    if (catalogRef.current) {
      const top = catalogRef.current.getBoundingClientRect().top + window.scrollY - 72
      window.scrollTo({ top, behavior: 'smooth' })
    }
  }

  const activeSection = selectedCategory === 'ALL'
    ? null
    : sections.find(s => s.category === selectedCategory) || null

  return (
    <div style={{ fontFamily: 'Inter, sans-serif', backgroundColor: 'var(--cream, #F7F4EF)' }}>
      <Navbar />

      {/* ── DELIVERY LOCATION STRIP (Chowdeck-style) ── */}
      <div style={{
        backgroundColor: '#FAF7F2',
        borderBottom: '1px solid #EBE4DA',
      }}>
        <div style={{
          maxWidth: 1200, margin: '0 auto',
          padding: isMobile ? '9px 16px' : '10px 28px',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
        }}>
          <button
            type="button"
            onClick={() => setShowLocationModal(true)}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 8,
              background: 'none', border: 'none', padding: 0,
              cursor: 'pointer', fontFamily: 'Inter, sans-serif',
              color: '#1D1D1D', minWidth: 0, textAlign: 'left',
            }}
          >
            <span style={{
              width: 28, height: 28, borderRadius: '50%',
              backgroundColor: '#FFF0DF', color: '#BE6B1A',
              display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
              flexShrink: 0,
            }}>
              <MapPin size={15} strokeWidth={2.4} />
            </span>
            <span style={{ fontSize: isMobile ? 12 : 13, minWidth: 0 }}>
              <span style={{ color: '#7F766B', fontWeight: 500 }}>Delivering to </span>
              <strong style={{ color: '#1A1A1A', fontWeight: 800 }}>
                {deliveryLoc?.name || 'Set your campus / Mayfair location'}
              </strong>
              <span style={{ color: '#BE6B1A', fontWeight: 700, marginLeft: 6 }}>
                {deliveryLoc ? 'Change' : 'Set now →'}
              </span>
            </span>
          </button>

          {!isMobile && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, fontSize: 11.5, color: '#6E665C', fontWeight: 600 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <Zap size={13} color="#BE6B1A" /> Instant Delivery
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <Package size={13} color="#16A34A" /> Bulk Pickup (8am · 12pm · 3pm · 6pm)
              </span>
            </div>
          )}
        </div>
      </div>

      {/* ── HERO ── */}
      <section style={{
        position: 'relative', overflow: 'hidden',
        minHeight: isMobile ? 420 : 500, backgroundColor: '#1E1A16',
      }}>
        <img
          src={HERO_IMAGES[heroIdx]} alt="Fresh campus groceries"
          loading="eager"
          decoding="sync"
          style={{
            position: 'absolute', inset: 0,
            width: '100%', height: '100%', objectFit: 'cover',
            objectPosition: 'center center',
            opacity: heroOpacity,
            transition: 'opacity 0.4s ease',
            filter: 'contrast(1.04) saturate(1.06)',
          }}
        />
        <div style={{
          position: 'absolute', inset: 0,
          background: isMobile
            ? 'linear-gradient(to bottom, rgba(20,16,12,0.18) 0%, rgba(20,16,12,0.62) 100%)'
            : 'linear-gradient(90deg, rgba(20,16,12,0.58) 0%, rgba(20,16,12,0.22) 50%, rgba(20,16,12,0.06) 100%)',
        }} />
        <div style={{
          position: 'relative', zIndex: 2,
          maxWidth: 1200, margin: '0 auto',
          padding: isMobile ? '28px 16px' : '28px 28px',
          minHeight: isMobile ? 420 : 500,
          display: 'flex', alignItems: isMobile ? 'flex-end' : 'center',
        }}>
          <div style={{
            maxWidth: isMobile ? '100%' : 500,
            padding: isMobile ? '22px 18px 24px' : '42px 44px',
            backgroundColor: 'rgba(255,255,255,0.91)',
            borderRadius: isMobile ? 16 : 20,
            backdropFilter: 'blur(8px)',
            boxShadow: '0 6px 32px rgba(0,0,0,0.08)',
            width: '100%',
          }}>
            <span style={{
              display: 'inline-block', backgroundColor: '#F5E6CC', color: '#7A4F28',
              fontSize: isMobile ? 9 : 10, fontWeight: 800, letterSpacing: '0.12em',
              padding: '5px 12px', borderRadius: 999, marginBottom: isMobile ? 10 : 16,
            }}>
              OAU CAMPUS &amp; MAYFAIR DELIVERY
            </span>
            <h1 style={{
              fontSize: isMobile ? 25 : 44, fontWeight: 900, lineHeight: 1.1,
              letterSpacing: '-1.2px', color: '#1A1A1A', margin: '0 0 12px',
            }}>
              Fresh groceries,{' '}
              <span style={{ color: '#BE6B1A' }}>instant or bulk pickup.</span>
            </h1>
            <p style={{
              fontSize: isMobile ? 12.5 : 14, color: '#6E665C',
              lineHeight: 1.65, margin: '0 0 20px',
            }}>
              Order direct Instant Delivery to your hall gate, or save up to 60% with scheduled Bulk Pickup at central campus hubs &amp; Mayfair.
            </p>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button
                onClick={() => navigate('/marketplace')}
                style={{
                  backgroundColor: '#BE6B1A', color: 'white', border: 'none',
                  borderRadius: 999, padding: isMobile ? '11px 20px' : '13px 28px',
                  fontWeight: 800, fontSize: isMobile ? 11 : 12,
                  letterSpacing: '0.08em', cursor: 'pointer', fontFamily: 'Inter, sans-serif',
                }}
              >
                SHOP ALL GOODS
              </button>
              <button
                onClick={() => navigate('/special-deals')}
                style={{
                  backgroundColor: 'white', color: '#1A1A1A',
                  border: '1.5px solid #D0CBC4', borderRadius: 999,
                  padding: isMobile ? '11px 18px' : '13px 24px',
                  fontWeight: 700, fontSize: isMobile ? 11 : 12,
                  letterSpacing: '0.06em', cursor: 'pointer', fontFamily: 'Inter, sans-serif',
                  display: 'inline-flex', alignItems: 'center', gap: 6,
                }}
              >
                <Sparkles size={13} color="#BE6B1A" /> SPECIAL DEALS
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* ── CHOWDECK-STYLE STICKY CATEGORY BAR ── */}
      <div
        ref={catalogRef}
        style={{
          position: 'sticky',
          top: 60,
          zIndex: 60,
          backgroundColor: 'rgba(247, 244, 239, 0.96)',
          backdropFilter: 'blur(8px)',
          borderBottom: '1px solid #E9E2D8',
          padding: isMobile ? '12px 0' : '14px 0',
        }}
      >
        <div style={{ maxWidth: 1200, margin: '0 auto', padding: isMobile ? '0 16px' : '0 28px' }}>
          <div style={{
            display: 'flex',
            gap: isMobile ? 8 : 10,
            overflowX: 'auto',
            scrollbarWidth: 'none',
            WebkitOverflowScrolling: 'touch',
            alignItems: 'center',
          }}>
            <button
              type="button"
              onClick={() => setSelectedCategory('ALL')}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 7,
                padding: isMobile ? '8px 14px' : '9px 16px',
                borderRadius: 999,
                border: `1.5px solid ${selectedCategory === 'ALL' ? '#1A1A1A' : '#E2DBD0'}`,
                backgroundColor: selectedCategory === 'ALL' ? '#1A1A1A' : 'white',
                color: selectedCategory === 'ALL' ? 'white' : '#1D1D1D',
                fontWeight: 800, fontSize: isMobile ? 11.5 : 12.5,
                cursor: 'pointer', whiteSpace: 'nowrap', flexShrink: 0,
                fontFamily: 'Inter, sans-serif', transition: 'all 0.15s',
              }}
            >
              <span>🛒</span> All Categories
            </button>

            {sections.map(sec => {
              const meta = CATEGORY_META[sec.category] || { icon: '📦', short: sec.category }
              const active = selectedCategory === sec.category
              return (
                <button
                  key={sec.category}
                  type="button"
                  onClick={() => handlePickCategory(sec.category)}
                  style={{
                    display: 'inline-flex', alignItems: 'center', gap: 7,
                    padding: isMobile ? '8px 13px' : '9px 15px',
                    borderRadius: 999,
                    border: `1.5px solid ${active ? '#BE6B1A' : '#E2DBD0'}`,
                    backgroundColor: active ? '#BE6B1A' : 'white',
                    color: active ? 'white' : '#39332E',
                    fontWeight: active ? 800 : 700,
                    fontSize: isMobile ? 11.5 : 12.5,
                    cursor: 'pointer', whiteSpace: 'nowrap', flexShrink: 0,
                    fontFamily: 'Inter, sans-serif', transition: 'all 0.15s',
                  }}
                >
                  <span>{meta.icon}</span>
                  <span>{meta.short}</span>
                  <span style={{
                    fontSize: 10, fontWeight: 800,
                    padding: '1px 6px', borderRadius: 999,
                    backgroundColor: active ? 'rgba(255,255,255,0.22)' : '#F5EFE6',
                    color: active ? 'white' : '#8C8479',
                  }}>
                    {sec.count}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      </div>

      {/* ── CATEGORIZED PRODUCT SESSIONS (CHOWDECK-STYLE) ── */}
      <section style={{ padding: isMobile ? '22px 0 32px' : '34px 0 44px' }}>
        <div style={{ maxWidth: 1200, margin: '0 auto', padding: isMobile ? '0 16px' : '0 28px' }}>
          {catalogLoading ? (
            <div style={{
              display: 'grid',
              gridTemplateColumns: `repeat(${cols}, 1fr)`,
              gap: isMobile ? 10 : 18,
            }}>
              {[...Array(8)].map((_, i) => (
                <div key={i} style={{ backgroundColor: 'white', borderRadius: 14, overflow: 'hidden', border: '1px solid rgba(0,0,0,0.06)' }}>
                  <div style={{ height: isMobile ? 136 : 182, backgroundColor: '#EFEAE2' }} />
                  <div style={{ padding: 14 }}>
                    <div style={{ height: 10, width: '55%', backgroundColor: '#EFEAE2', borderRadius: 4, marginBottom: 8 }} />
                    <div style={{ height: 12, width: '85%', backgroundColor: '#EFEAE2', borderRadius: 4, marginBottom: 14 }} />
                    <div style={{ height: 32, backgroundColor: '#EFEAE2', borderRadius: 8 }} />
                  </div>
                </div>
              ))}
            </div>
          ) : sections.length === 0 ? (
            <div style={{
              backgroundColor: 'white', borderRadius: 16, padding: '48px 24px',
              textAlign: 'center', border: '1px solid #E9E2D8',
            }}>
              <p style={{ fontSize: 36, margin: '0 0 10px' }}>🧺</p>
              <h3 style={{ fontSize: 18, fontWeight: 900, margin: '0 0 6px' }}>Fresh goods arriving soon</h3>
              <p style={{ fontSize: 13, color: '#7F766B', margin: '0 0 18px' }}>
                Explore the full marketplace or check out our verified campus vendors.
              </p>
              <button
                onClick={() => navigate('/marketplace')}
                style={{
                  backgroundColor: '#1A1A1A', color: 'white', border: 'none',
                  borderRadius: 999, padding: '12px 26px', fontWeight: 700, fontSize: 12, cursor: 'pointer',
                }}
              >
                VIEW MARKETPLACE
              </button>
            </div>
          ) : selectedCategory === 'ALL' ? (
            <>
              {sections.map(section => (
                <CategoryShelf key={section.category} section={section} isMobile={isMobile} />
              ))}
            </>
          ) : activeSection ? (
            <div>
              <div style={{
                display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                flexWrap: 'wrap', gap: 12, marginBottom: 18,
              }}>
                <div>
                  <button
                    type="button"
                    onClick={() => setSelectedCategory('ALL')}
                    style={{
                      background: 'none', border: 'none', padding: 0,
                      color: '#BE6B1A', fontSize: 12, fontWeight: 700,
                      cursor: 'pointer', marginBottom: 6, fontFamily: 'Inter, sans-serif',
                    }}
                  >
                    ← Back to all categories
                  </button>
                  <h2 style={{ fontSize: isMobile ? 20 : 28, fontWeight: 900, margin: 0, letterSpacing: '-0.5px' }}>
                    {(CATEGORY_META[activeSection.category]?.icon || '🛒')} {activeSection.category}
                  </h2>
                </div>
                <Link
                  to={`/marketplace?category=${encodeURIComponent(activeSection.category)}`}
                  style={{
                    fontSize: 12, fontWeight: 800, color: '#BE6B1A',
                    textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 4,
                  }}
                >
                  Filter &amp; see all ({activeSection.count}) <ArrowRight size={14} />
                </Link>
              </div>

              <div style={{
                display: 'grid',
                gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
                gap: isMobile ? 10 : 18,
              }}>
                {activeSection.products.map(p => (
                  <ProductCard key={p.id} product={p} />
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </section>

      {/* ── BROWSE VENDORS STRIP ── */}
      <section style={{ padding: '0 0 28px' }}>
        <div style={{ maxWidth: 1200, margin: '0 auto', padding: isMobile ? '0 16px' : '0 28px' }}>
          <div
            onClick={() => navigate('/vendors')}
            style={{
              backgroundColor: 'white', border: '1px solid #E8E1D7',
              borderRadius: 16,
              padding: isMobile ? '14px 16px' : '18px 24px',
              display: 'flex', alignItems: 'center',
              justifyContent: 'space-between', cursor: 'pointer',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div style={{
                width: isMobile ? 38 : 44, height: isMobile ? 38 : 44,
                borderRadius: 12, backgroundColor: '#FFF3E4',
                display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20,
              }}>
                🏪
              </div>
              <div>
                <p style={{ fontSize: isMobile ? 13.5 : 15, fontWeight: 800, margin: '0 0 2px', color: '#1D1D1D' }}>
                  Browse Verified Campus Vendors
                </p>
                <p style={{ fontSize: isMobile ? 11 : 12.5, color: '#7F766B', margin: 0 }}>
                  Compare prices, distances, and delivery options across OAU &amp; Ile-Ife
                </p>
              </div>
            </div>
            <div style={{
              display: 'flex', alignItems: 'center', gap: 4,
              color: '#BE6B1A', fontSize: 12, fontWeight: 800,
            }}>
              {!isMobile && 'View all'} <ArrowRight size={15} />
            </div>
          </div>
        </div>
      </section>

      {/* ── DELIVERY & ESCROW VALUE CARDS + SELLER CTA ── */}
      <section style={{ padding: '0 0 56px' }}>
        <div style={{ maxWidth: 1200, margin: '0 auto', padding: isMobile ? '0 16px' : '0 28px' }}>
          <div style={{
            display: 'grid',
            gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, 1fr)',
            gap: 14,
            marginBottom: 18,
          }}>
            {FEATURES.map(f => (
              <div key={f.title} style={{
                backgroundColor: 'white', borderRadius: 14,
                padding: isMobile ? '16px' : '22px 20px',
                border: '1px solid #EBE4DA',
              }}>
                <div style={{
                  width: 38, height: 38, borderRadius: 10,
                  backgroundColor: '#FFF3E4', color: '#BE6B1A',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  marginBottom: 12,
                }}>
                  {f.icon}
                </div>
                <h4 style={{ fontSize: 13, fontWeight: 900, letterSpacing: '0.03em', margin: '0 0 5px', color: '#1D1D1D' }}>
                  {f.title.toUpperCase()}
                </h4>
                <p style={{ fontSize: 12, color: '#7F766B', lineHeight: 1.55, margin: 0 }}>
                  {f.desc}
                </p>
              </div>
            ))}
          </div>

          {user?.role !== 'VENDOR' ? (
            <div
              onClick={() => navigate('/vendor-onboarding')}
              style={{
                backgroundColor: '#BE6B1A', borderRadius: 16,
                padding: isMobile ? '20px' : '26px 30px',
                display: 'flex', justifyContent: 'space-between',
                alignItems: 'center', cursor: 'pointer',
              }}
            >
              <div>
                <h3 style={{ fontSize: isMobile ? 17 : 22, fontWeight: 900, color: 'white', margin: '0 0 4px' }}>
                  BECOME A SELLER ON BUYLENCE
                </h3>
                <p style={{ color: 'rgba(255,255,255,0.88)', fontSize: 12.5, margin: 0 }}>
                  Turn your hostel room or kiosk into a thriving campus store with Instant &amp; Bulk delivery support.
                </p>
              </div>
              <ArrowRight size={22} color="white" />
            </div>
          ) : (
            <div
              onClick={() => navigate('/vendor/dashboard')}
              style={{
                backgroundColor: '#1A1A1A', borderRadius: 16,
                padding: isMobile ? '20px' : '26px 30px',
                display: 'flex', justifyContent: 'space-between',
                alignItems: 'center', cursor: 'pointer',
              }}
            >
              <div>
                <h3 style={{ fontSize: isMobile ? 17 : 22, fontWeight: 900, color: 'white', margin: '0 0 4px' }}>
                  MANAGE YOUR STORE
                </h3>
                <p style={{ color: 'rgba(255,255,255,0.68)', fontSize: 12.5, margin: 0 }}>
                  View Instant &amp; Bulk orders, products, pricing and earnings.
                </p>
              </div>
              <ArrowRight size={22} color="white" />
            </div>
          )}
        </div>
      </section>

      {/* ── LOCATION MODAL ── */}
      {showLocationModal && (
        <div
          onClick={() => setShowLocationModal(false)}
          style={{
            position: 'fixed', inset: 0, zIndex: 1000,
            backgroundColor: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(6px)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16,
          }}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{
              backgroundColor: 'white', borderRadius: 18,
              width: '100%', maxWidth: 480, padding: '22px',
              boxShadow: '0 20px 50px rgba(0,0,0,0.25)',
              maxHeight: '90vh', overflowY: 'auto',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <MapPin size={18} color="#BE6B1A" />
                <h3 style={{ fontSize: 16, fontWeight: 900, margin: 0 }}>Set Delivery Location</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowLocationModal(false)}
                aria-label="Close"
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#7F766B' }}
              >
                <X size={18} />
              </button>
            </div>

            <p style={{ fontSize: 12.5, color: '#7F766B', margin: '0 0 14px', lineHeight: 1.5 }}>
              Use your verified GPS location or pick your campus hall / Mayfair area so we can calculate accurate delivery fees and highlight your closest Bulk Pickup Hub.
            </p>

            <LocationPicker
              value={deliveryLoc?.name || ''}
              latitude={deliveryLoc?.latitude ?? null}
              longitude={deliveryLoc?.longitude ?? null}
              onChange={loc => setDeliveryLoc(loc)}
              label="YOUR LOCATION"
              placeholder="Choose hall, campus landmark or off-campus area..."
              defaultMapOpen
              inputStyle={{
                width: '100%', padding: '11px 12px', border: '1px solid #E4DDD3',
                borderRadius: 8, fontSize: 13, outline: 'none', boxSizing: 'border-box',
                backgroundColor: 'white', fontFamily: 'Inter, sans-serif',
              }}
              labelStyle={{
                fontSize: 10, fontWeight: 800, letterSpacing: '0.1em',
                color: '#39332E', display: 'block',
              }}
            />

            <button
              type="button"
              onClick={() => setShowLocationModal(false)}
              style={{
                width: '100%', marginTop: 16, padding: '12px',
                backgroundColor: '#1A1A1A', color: 'white', border: 'none',
                borderRadius: 10, fontWeight: 800, fontSize: 13, cursor: 'pointer',
                fontFamily: 'Inter, sans-serif',
              }}
            >
              Confirm Location
            </button>
          </div>
        </div>
      )}

      <Footer />
    </div>
  )
}

const arrowBtn = {
  width: 32, height: 32, borderRadius: '50%',
  border: '1px solid #E4DDD3', backgroundColor: 'white',
  color: '#1D1D1D', display: 'flex', alignItems: 'center',
  justifyContent: 'center', cursor: 'pointer', padding: 0,
}
