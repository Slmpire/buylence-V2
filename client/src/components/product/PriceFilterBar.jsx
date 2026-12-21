import { SlidersHorizontal, X } from 'lucide-react'
import { useIsMobile } from '../../hooks/useWindowSize'

const PRESETS = [
  { label: 'All prices', min: '', max: '' },
  { label: 'Under ₦1,000', min: '', max: '1000' },
  { label: '₦1k – ₦3k', min: '1000', max: '3000' },
  { label: '₦3k – ₦6k', min: '3000', max: '6000' },
  { label: '₦6,000+', min: '6000', max: '' },
]

export default function PriceFilterBar({
  priceMin = '',
  priceMax = '',
  onChangePriceMin,
  onChangePriceMax,
  sort,
  onChangeSort,
  sortOptions = [
    { value: 'newest', label: 'Newest First' },
    { value: 'price_asc', label: 'Price: Low to High' },
    { value: 'price_desc', label: 'Price: High to Low' },
  ],
  onReset,
}) {
  const isMobile = useIsMobile()
  const hasPriceFilter = priceMin !== '' || priceMax !== ''

  return (
    <div style={{
      backgroundColor: 'white',
      border: '1px solid #EAE3D9',
      borderRadius: 12,
      padding: isMobile ? '12px' : '12px 16px',
      marginBottom: isMobile ? 14 : 20,
      display: 'flex',
      flexDirection: 'column',
      gap: 10,
      fontFamily: 'Inter, sans-serif',
    }}>
      {/* Top row: Min / Max + Sort */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: 10,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', flex: 1 }}>
          <span style={{
            display: 'inline-flex', alignItems: 'center', gap: 5,
            fontSize: 11, fontWeight: 800, color: '#7F766B', letterSpacing: '0.06em',
          }}>
            <SlidersHorizontal size={13} color="#BE864B" /> PRICE (₦)
          </span>

          <input
            type="number"
            min="0"
            inputMode="numeric"
            value={priceMin}
            onChange={e => onChangePriceMin(e.target.value)}
            placeholder="Min ₦"
            aria-label="Minimum price"
            style={{
              width: isMobile ? 86 : 98,
              padding: '7px 10px',
              border: '1px solid #E4DDD3',
              borderRadius: 8,
              fontSize: 12,
              outline: 'none',
              backgroundColor: '#FAF8F5',
              color: '#1D1D1D',
              fontFamily: 'Inter, sans-serif',
            }}
          />
          <span style={{ fontSize: 12, color: '#9C9488' }}>–</span>
          <input
            type="number"
            min="0"
            inputMode="numeric"
            value={priceMax}
            onChange={e => onChangePriceMax(e.target.value)}
            placeholder="Max ₦"
            aria-label="Maximum price"
            style={{
              width: isMobile ? 86 : 98,
              padding: '7px 10px',
              border: '1px solid #E4DDD3',
              borderRadius: 8,
              fontSize: 12,
              outline: 'none',
              backgroundColor: '#FAF8F5',
              color: '#1D1D1D',
              fontFamily: 'Inter, sans-serif',
            }}
          />

          {hasPriceFilter && (
            <button
              type="button"
              onClick={() => {
                onChangePriceMin('')
                onChangePriceMax('')
                if (onReset) onReset()
              }}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 4,
                padding: '6px 10px', borderRadius: 999,
                border: '1px solid #FECACA', backgroundColor: '#FEF2F2',
                color: '#DC2626', fontSize: 11, fontWeight: 700, cursor: 'pointer',
                fontFamily: 'Inter, sans-serif',
              }}
            >
              <X size={11} /> Clear
            </button>
          )}
        </div>

        {onChangeSort && (
          <select
            value={sort}
            onChange={e => onChangeSort(e.target.value)}
            aria-label="Sort products"
            style={{
              padding: '8px 12px',
              border: '1px solid #E4DDD3',
              borderRadius: 8,
              fontSize: 12,
              fontWeight: 700,
              backgroundColor: 'white',
              cursor: 'pointer',
              outline: 'none',
              color: '#1D1D1D',
              fontFamily: 'Inter, sans-serif',
            }}
          >
            {sortOptions.map(o => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
        )}
      </div>

      {/* Quick preset price chips */}
      <div style={{
        display: 'flex',
        gap: 6,
        overflowX: 'auto',
        scrollbarWidth: 'none',
        paddingBottom: 2,
      }}>
        {PRESETS.map(p => {
          const active = String(priceMin) === p.min && String(priceMax) === p.max
          return (
            <button
              key={p.label}
              type="button"
              onClick={() => {
                onChangePriceMin(p.min)
                onChangePriceMax(p.max)
              }}
              style={{
                padding: '5px 11px',
                borderRadius: 999,
                border: `1px solid ${active ? '#BE6B1A' : '#E4DDD3'}`,
                backgroundColor: active ? '#FFF8F2' : 'white',
                color: active ? '#BE6B1A' : '#7F766B',
                fontSize: 11,
                fontWeight: active ? 800 : 600,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                flexShrink: 0,
                fontFamily: 'Inter, sans-serif',
              }}
            >
              {p.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}
