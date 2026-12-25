import { useState, useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import Navbar from '../../components/common/Navbar'
import Footer from '../../components/common/Footer'
import ProductCard from '../../components/product/ProductCard'
import PriceFilterBar from '../../components/product/PriceFilterBar'
import { PRODUCT_CATEGORIES } from '../../constants/productOptions'
import { useIsMobile } from '../../hooks/useWindowSize'
import { getEffectivePrice, matchesPriceFilter } from '../../lib/pricing'
import api from '../../lib/axios'

const CATEGORIES = ['All', ...PRODUCT_CATEGORIES]

export default function Marketplace() {
  const isMobile = useIsMobile()
  const [searchParams, setSearchParams] = useSearchParams()

  const initialCat = searchParams.get('category') || 'All'
  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [activeCategory, setActiveCategory] = useState(initialCat)
  const [search, setSearch] = useState(searchParams.get('q') || '')
  const [sort, setSort] = useState('newest')
  const [priceMin, setPriceMin] = useState('')
  const [priceMax, setPriceMax] = useState('')
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)

  // Keep category synced if URL ?category=... changes (e.g. from Home "See all")
  useEffect(() => {
    const urlCat = searchParams.get('category') || 'All'
    if (urlCat !== activeCategory) {
      setActiveCategory(urlCat)
      setPage(1)
    }
  }, [searchParams])

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchProducts()
    }, 220)
    return () => clearTimeout(timer)
  }, [activeCategory, sort, priceMin, priceMax, page, searchParams])

  async function fetchProducts() {
    setLoading(true)
    setError(null)
    try {
      const filter = searchParams.get('filter')
      const params = {
        page,
        limit: 12,
        sort,
        ...(activeCategory !== 'All' && { category: activeCategory }),
        ...(search.trim() && { search: search.trim() }),
        ...(priceMin !== '' && { priceMin }),
        ...(priceMax !== '' && { priceMax }),
        ...(filter === 'flash' || filter === 'special' ? { flashDeal: true } : {}),
      }
      const res = await api.get('/products', { params })
      let list = res.data.products || []

      // Safety client-side enforcement in case a cached/older backend ignores price params
      if (priceMin !== '' || priceMax !== '') {
        list = list.filter(p => matchesPriceFilter(p, priceMin, priceMax))
      }
      if (sort === 'price_asc') {
        list = [...list].sort((a, b) => getEffectivePrice(a) - getEffectivePrice(b))
      } else if (sort === 'price_desc') {
        list = [...list].sort((a, b) => getEffectivePrice(b) - getEffectivePrice(a))
      }

      setProducts(list)
      setTotal(res.data.total ?? list.length)
    } catch (err) {
      setError('Failed to load products.')
      console.error(err)
    } finally {
      setLoading(false)
    }
  }

  function handleCategoryPick(cat) {
    setActiveCategory(cat)
    setPage(1)
    const next = new URLSearchParams(searchParams)
    if (cat === 'All') next.delete('category')
    else next.set('category', cat)
    setSearchParams(next, { replace: true })
  }

  function handleSearch(e) {
    e.preventDefault()
    setPage(1)
    fetchProducts()
  }

  const totalPages = Math.max(1, Math.ceil(total / 12))

  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#F5F2ED', fontFamily: 'Inter, sans-serif' }}>
      <Navbar />

      {/* ── Hero ── */}
      <div style={{
        backgroundColor: '#1A1A1A',
        padding: isMobile ? '28px 16px 24px' : '40px 32px',
        textAlign: 'center',
      }}>
        <p style={{
          fontSize: isMobile ? 10 : 11, fontWeight: 700,
          letterSpacing: '0.14em', color: '#BE864B', marginBottom: 8,
        }}>
          OAU CAMPUS MARKETPLACE
        </p>
        <h1 style={{
          fontSize: isMobile ? 24 : 36, fontWeight: 900, color: 'white',
          letterSpacing: '-0.8px', marginBottom: 8, lineHeight: 1.1,
        }}>
          {isMobile ? 'Campus essentials, delivered.' : 'Campus essentials, delivered to your hall or hub'}
        </h1>

        <form onSubmit={handleSearch} style={{
          maxWidth: 480, margin: '16px auto 0',
          display: 'flex', gap: 0,
          backgroundColor: 'white', borderRadius: 10,
          padding: isMobile ? '3px 3px 3px 12px' : '4px 4px 4px 16px',
        }}>
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search products, categories..."
            style={{
              flex: 1, border: 'none', outline: 'none',
              fontSize: 14,
              backgroundColor: 'transparent',
              fontFamily: 'Inter, sans-serif', color: '#1D1D1D',
            }}
          />
          <button type="submit" style={{
            padding: isMobile ? '10px 14px' : '10px 20px',
            backgroundColor: '#BE6B1A', color: 'white',
            border: 'none', borderRadius: 8,
            fontWeight: 700, fontSize: isMobile ? 11 : 13,
            cursor: 'pointer', whiteSpace: 'nowrap',
            fontFamily: 'Inter, sans-serif',
          }}>
            SEARCH
          </button>
        </form>
      </div>

      {/* ── Content ── */}
      <div style={{
        maxWidth: 1140, margin: '0 auto',
        padding: isMobile ? '16px 16px 64px' : '28px 28px 64px',
      }}>

        {/* Category pills */}
        <div style={{
          display: 'flex', gap: isMobile ? 6 : 8,
          overflowX: 'auto', scrollbarWidth: 'none',
          marginBottom: isMobile ? 14 : 18,
          paddingBottom: 4,
          WebkitOverflowScrolling: 'touch',
        }}>
          {CATEGORIES.map(cat => (
            <button
              key={cat}
              onClick={() => handleCategoryPick(cat)}
              style={{
                padding: isMobile ? '7px 14px' : '8px 16px',
                borderRadius: 999, border: '1.5px solid',
                borderColor: activeCategory === cat ? '#1A1A1A' : '#E4DDD3',
                backgroundColor: activeCategory === cat ? '#1A1A1A' : 'white',
                color: activeCategory === cat ? 'white' : '#7F766B',
                fontSize: isMobile ? 11 : 12, fontWeight: 700,
                cursor: 'pointer', transition: 'all 0.15s',
                fontFamily: 'Inter, sans-serif', whiteSpace: 'nowrap',
                flexShrink: 0,
              }}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Working Price Filter + Sort bar */}
        <PriceFilterBar
          priceMin={priceMin}
          priceMax={priceMax}
          onChangePriceMin={v => { setPriceMin(v); setPage(1) }}
          onChangePriceMax={v => { setPriceMax(v); setPage(1) }}
          sort={sort}
          onChangeSort={v => { setSort(v); setPage(1) }}
        />

        {/* Results count */}
        <div style={{ marginBottom: isMobile ? 12 : 16 }}>
          <p style={{ fontSize: isMobile ? 12 : 13, color: '#9C9488', margin: 0 }}>
            {loading ? 'Loading...' : (
              <>
                <strong style={{ color: '#1D1D1D' }}>{total}</strong> product{total === 1 ? '' : 's'}
                {activeCategory !== 'All' && ` in ${activeCategory}`}
                {(priceMin !== '' || priceMax !== '') && (
                  <> · Price {priceMin ? `₦${Number(priceMin).toLocaleString()}` : '₦0'} – {priceMax ? `₦${Number(priceMax).toLocaleString()}` : 'Any'}</>
                )}
              </>
            )}
          </p>
        </div>

        {/* Product grid */}
        {loading ? (
          <div style={{
            display: 'grid',
            gridTemplateColumns: isMobile ? 'repeat(2, minmax(0, 1fr))' : 'repeat(4, minmax(0, 1fr))',
            gap: isMobile ? 10 : 18,
          }}>
            {[...Array(isMobile ? 4 : 8)].map((_, i) => (
              <div key={i} style={{
                backgroundColor: 'white', borderRadius: 12,
                overflow: 'hidden', border: '1px solid rgba(0,0,0,0.06)',
              }}>
                <div style={{ height: isMobile ? 140 : 160, backgroundColor: '#F0EDE8' }} />
                <div style={{ padding: isMobile ? 10 : 14 }}>
                  <div style={{ height: 10, backgroundColor: '#F0EDE8', borderRadius: 4, marginBottom: 6 }} />
                  <div style={{ height: 10, backgroundColor: '#F0EDE8', borderRadius: 4, width: '60%' }} />
                </div>
              </div>
            ))}
          </div>
        ) : error ? (
          <div style={{ textAlign: 'center', padding: '80px 0' }}>
            <p style={{ fontSize: 40, marginBottom: 12 }}>⚠️</p>
            <h3 style={{ fontSize: isMobile ? 15 : 16, fontWeight: 800, marginBottom: 8 }}>
              Failed to load products
            </h3>
            <p style={{ fontSize: 13, color: '#9C9488', marginBottom: 20 }}>{error}</p>
            <button
              onClick={fetchProducts}
              style={{
                padding: '10px 24px', backgroundColor: '#1A1A1A',
                color: 'white', border: 'none', borderRadius: 8,
                fontWeight: 700, fontSize: 13, cursor: 'pointer',
              }}
            >
              Try Again
            </button>
          </div>
        ) : products.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '64px 0' }}>
            <p style={{ fontSize: 40, marginBottom: 12 }}>🔍</p>
            <h3 style={{ fontSize: isMobile ? 15 : 16, fontWeight: 800, marginBottom: 8 }}>
              No products match these filters
            </h3>
            <p style={{ fontSize: 13, color: '#9C9488', marginBottom: 16 }}>
              Try adjusting your price range, category, or search term.
            </p>
            {(priceMin !== '' || priceMax !== '' || activeCategory !== 'All' || search) && (
              <button
                onClick={() => { setPriceMin(''); setPriceMax(''); setSearch(''); handleCategoryPick('All') }}
                style={{
                  padding: '10px 22px', backgroundColor: '#1A1A1A', color: 'white',
                  border: 'none', borderRadius: 999, fontWeight: 700, fontSize: 12, cursor: 'pointer',
                }}
              >
                Reset all filters
              </button>
            )}
          </div>
        ) : (
          <div style={{
            display: 'grid',
            gridTemplateColumns: isMobile ? 'repeat(2, minmax(0, 1fr))' : 'repeat(4, minmax(0, 1fr))',
            gap: isMobile ? 10 : 18,
          }}>
            {products.map(product => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}

        {/* Pagination */}
        {!loading && total > 12 && (
          <div style={{
            display: 'flex', justifyContent: 'center',
            alignItems: 'center', gap: 8, marginTop: isMobile ? 28 : 40,
          }}>
            <button
              onClick={() => setPage(p => Math.max(1, p - 1))}
              disabled={page === 1}
              style={{
                padding: isMobile ? '8px 14px' : '9px 18px',
                border: '1px solid #E4DDD3',
                backgroundColor: 'white', borderRadius: 8,
                fontSize: isMobile ? 11 : 12, fontWeight: 600,
                cursor: page === 1 ? 'not-allowed' : 'pointer',
                color: page === 1 ? '#C8B89A' : '#1D1D1D',
                fontFamily: 'Inter, sans-serif',
              }}
            >
              ← Prev
            </button>
            <span style={{
              padding: '9px 12px', fontSize: isMobile ? 11 : 12,
              color: '#9C9488', fontWeight: 600,
            }}>
              {page} / {totalPages}
            </span>
            <button
              onClick={() => setPage(p => p + 1)}
              disabled={page >= totalPages}
              style={{
                padding: isMobile ? '8px 14px' : '9px 18px',
                border: '1px solid #E4DDD3',
                backgroundColor: 'white', borderRadius: 8,
                fontSize: isMobile ? 11 : 12, fontWeight: 600,
                cursor: page >= totalPages ? 'not-allowed' : 'pointer',
                color: page >= totalPages ? '#C8B89A' : '#1D1D1D',
                fontFamily: 'Inter, sans-serif',
              }}
            >
              Next →
            </button>
          </div>
        )}
      </div>

      <Footer />
    </div>
  )
}
