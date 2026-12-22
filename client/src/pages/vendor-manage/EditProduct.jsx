import { useState, useEffect } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Upload, X, Link as LinkIcon } from 'lucide-react'
import VendorLayout from '../../components/vendor/VendorLayout'
import UnitsEditor, { emptyUnit, unitFromServer, unitsToPayload } from '../../components/vendor/UnitsEditor'
import LocationMultiSelect from '../../components/common/LocationMultiSelect'
import { Spinner, PageLoader } from '../../components/common/GlobalLoader'
import { PRODUCT_CATEGORIES } from '../../constants/productOptions'
import { useIsMobile } from '../../hooks/useWindowSize'
import { compressImageFile } from '../../lib/imageUpload'
import api from '../../lib/axios'
import { toast } from '../../store/toastStore'

export default function EditProduct() {
  const { id } = useParams()
  const navigate = useNavigate()
  const isMobile = useIsMobile()

  const [form, setForm] = useState({
    name: '', category: '', description: '', sku: '',
    availableHalls: [],
  })
  const [images, setImages] = useState([])
  const [imageUrlInput, setImageUrlInput] = useState('')
  const [processingImg, setProcessingImg] = useState(false)
  const [units, setUnits] = useState([emptyUnit()])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    // The edit route returns the REAL prices, with any running deal left out
    api.get(`/products/${id}/edit`)
      .then(res => {
        const p = res.data.product
        setForm({
          name: p.name || '',
          category: p.category || '',
          description: p.description || '',
          sku: p.sku || '',
          availableHalls: p.availableHalls || [],
        })
        setImages(Array.isArray(p.images) ? p.images : [])

        if (p.units?.length) {
          setUnits(p.units.map(unitFromServer))
        } else {
          // Product from before options existed: show its single price and stock
          setUnits([{
            ...emptyUnit(),
            label: String(p.unit || 'Piece').replace(/^per\s+/i, ''),
            price: p.price,
            comparePrice: p.comparePrice ?? '',
            stock: p.stock,
          }])
        }
      })
      .catch(() => setError('Failed to load product.'))
      .finally(() => setLoading(false))
  }, [id])

  function handleChange(k, v) {
    setForm(p => ({ ...p, [k]: v }))
    setError('')
  }

  async function handleImageUpload(e) {
    const files = Array.from(e.target.files || [])
    e.target.value = ''
    if (!files.length) return
    setProcessingImg(true)
    try {
      const remaining = Math.max(0, 4 - images.length)
      const compressed = []
      for (const f of files.slice(0, remaining)) {
        compressed.push(await compressImageFile(f))
      }
      setImages(prev => [...prev, ...compressed].slice(0, 4))
    } catch (err) {
      toast.error(err.message || 'Could not process image.')
    } finally {
      setProcessingImg(false)
    }
  }

  function addImageUrl() {
    const url = imageUrlInput.trim()
    if (!/^https?:\/\/.+/i.test(url)) {
      return toast.error('Please enter a valid image URL starting with https://')
    }
    if (images.length >= 4) return toast.error('Maximum 4 photos per product.')
    setImages(prev => [...prev, url])
    setImageUrlInput('')
  }

  async function handleSave() {
    if (!form.name.trim()) return setError('Please enter a product name.')
    if (!form.category) return setError('Please select a category.')
    if (units.some(u => !u.label.trim())) return setError('Every option needs a name, like Pack or Carton.')
    if (units.some(u => !String(u.price).trim())) return setError('Every option needs a price.')
    if (units.some(u => u.dealOn && !String(u.dealPrice).trim())) {
      return setError('Enter a deal price, or turn the special deal off.')
    }

    setSaving(true)
    setError('')
    try {
      await api.patch(`/products/${id}`, {
        name: form.name.trim(),
        category: form.category,
        description: form.description || '',
        sku: form.sku || null,
        availableHalls: form.availableHalls,
        images,
        units: unitsToPayload(units),
      })
      toast.success('Product updated.')
      navigate('/vendor/products')
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to update product.')
    } finally {
      setSaving(false)
    }
  }

  const inp = {
    width: '100%', padding: '10px 14px',
    border: '1px solid #E4DDD3', borderRadius: 8,
    fontSize: isMobile ? 15 : 13, outline: 'none',
    backgroundColor: 'white', transition: 'border-color 0.15s',
    boxSizing: 'border-box', fontFamily: 'Inter, sans-serif', color: '#2B2B2B',
  }

  const lbl = {
    fontSize: 11, fontWeight: 700, letterSpacing: '0.07em',
    color: '#39332E', marginBottom: 5, display: 'block',
  }

  const focusOn = e => { e.target.style.borderColor = '#BE864B' }
  const focusOff = e => { e.target.style.borderColor = '#E4DDD3' }

  const card = {
    backgroundColor: 'white',
    border: '1px solid rgba(0,0,0,0.07)',
    borderRadius: 12, padding: isMobile ? '16px' : '20px 22px',
  }

  if (loading) {
    return (
      <VendorLayout>
        <PageLoader label="Loading product..." minHeight="50vh" />
      </VendorLayout>
    )
  }

  return (
    <VendorLayout searchPlaceholder="Search inventory...">
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 20 }}>
        <button
          onClick={() => navigate('/vendor/products')}
          style={{
            display: 'flex', alignItems: 'center', gap: 5,
            background: 'none', border: 'none',
            color: '#7F766B', cursor: 'pointer',
            fontSize: 12, fontWeight: 600, padding: 0,
            fontFamily: 'Inter, sans-serif', flexShrink: 0,
          }}
        >
          <ArrowLeft size={14} /> {!isMobile && 'Back'}
        </button>
        {!isMobile && <div style={{ width: 1, height: 16, backgroundColor: '#E4DDD3' }} />}
        <h1 style={{ fontSize: isMobile ? 18 : 22, fontWeight: 900, margin: 0, color: '#1D1D1D', letterSpacing: '-0.3px' }}>
          Edit Product
        </h1>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 14, maxWidth: 720 }}>

        {/* Basic info */}
        <div style={card}>
          <p style={{ fontSize: 13, fontWeight: 700, margin: '0 0 14px', color: '#1D1D1D' }}>
            Product Information
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div>
              <label style={lbl}>PRODUCT NAME</label>
              <input
                type="text" value={form.name}
                onChange={e => handleChange('name', e.target.value)}
                style={inp} onFocus={focusOn} onBlur={focusOff}
              />
            </div>

            <div>
              <label style={lbl}>CATEGORY</label>
              <select
                value={form.category}
                onChange={e => handleChange('category', e.target.value)}
                style={{ ...inp, cursor: 'pointer' }}
                onFocus={focusOn} onBlur={focusOff}
              >
                <option value="">Select category</option>
                {/* Keep an older category visible even if it is not in the current list */}
                {form.category && !PRODUCT_CATEGORIES.includes(form.category) && (
                  <option value={form.category}>{form.category}</option>
                )}
                {PRODUCT_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>

            <div>
              <label style={lbl}>DESCRIPTION</label>
              <textarea
                value={form.description}
                onChange={e => handleChange('description', e.target.value)}
                rows={3}
                style={{ ...inp, resize: 'none', lineHeight: 1.6 }}
                onFocus={focusOn} onBlur={focusOff}
              />
            </div>

            <div>
              <label style={lbl}>SKU (OPTIONAL)</label>
              <input
                type="text" value={form.sku}
                onChange={e => handleChange('sku', e.target.value)}
                style={inp} onFocus={focusOn} onBlur={focusOff}
              />
            </div>
          </div>
        </div>

        {/* Ways to buy + pricing + deals */}
        <div style={card}>
          <p style={{ fontSize: 13, fontWeight: 700, margin: '0 0 4px', color: '#1D1D1D' }}>
            Ways to Buy, Pricing, Stock & Deals
          </p>
          <UnitsEditor
            units={units}
            onChange={u => { setUnits(u); setError('') }}
            inputStyle={inp}
            labelStyle={lbl}
            isMobile={isMobile}
          />
          <p style={{ fontSize: 11, color: '#9C9488', margin: '14px 0 0', lineHeight: 1.5 }}>
            Removing an option hides it from buyers. Past orders keep showing it.
          </p>
        </div>

        {/* Delivery coverage */}
        <div style={card}>
          <p style={{ fontSize: 13, fontWeight: 700, margin: '0 0 4px', color: '#1D1D1D' }}>
            Where can you deliver this?
          </p>
          <p style={{ fontSize: 12, color: '#7F766B', margin: '0 0 14px' }}>
            Choose every place you can deliver this product to.
          </p>
          <LocationMultiSelect
            value={form.availableHalls}
            onChange={areas => handleChange('availableHalls', areas)}
          />
        </div>

        {/* Product Photos */}
        <div style={card}>
          <p style={{ fontSize: 13, fontWeight: 700, margin: '0 0 4px', color: '#1D1D1D' }}>
            Product Photos ({images.length}/4)
          </p>
          <p style={{ fontSize: 12, color: '#7F766B', margin: '0 0 12px' }}>
            Upload new photos or paste an image link. The first photo appears as the product cover.
          </p>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
            <label
              htmlFor="edit-img-upload"
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 6,
                padding: '9px 14px', borderRadius: 8,
                border: '1.5px dashed #BE864B', backgroundColor: '#FFF8F2',
                color: '#9A5412', fontSize: 12, fontWeight: 700,
                cursor: images.length >= 4 ? 'not-allowed' : 'pointer',
                opacity: images.length >= 4 ? 0.5 : 1,
              }}
            >
              <Upload size={14} />
              {processingImg ? 'Optimizing…' : 'Upload Photo'}
            </label>
            <input
              id="edit-img-upload" type="file" accept="image/*" multiple
              disabled={images.length >= 4 || processingImg}
              style={{ display: 'none' }}
              onChange={handleImageUpload}
            />
            <div style={{ display: 'flex', gap: 6, flex: 1, minWidth: 200 }}>
              <input
                type="url"
                value={imageUrlInput}
                onChange={e => setImageUrlInput(e.target.value)}
                placeholder="Or paste https:// image URL"
                style={{ ...inp, padding: '8px 12px', fontSize: 12 }}
              />
              <button
                type="button"
                onClick={addImageUrl}
                disabled={images.length >= 4}
                style={{
                  padding: '8px 12px', borderRadius: 8, border: '1px solid #E4DDD3',
                  backgroundColor: 'white', color: '#1D1D1D', fontSize: 12, fontWeight: 700,
                  cursor: images.length >= 4 ? 'not-allowed' : 'pointer', flexShrink: 0,
                  display: 'inline-flex', alignItems: 'center', gap: 4,
                }}
              >
                <LinkIcon size={12} /> Add
              </button>
            </div>
          </div>

          {images.length > 0 && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(90px, 1fr))', gap: 10 }}>
              {images.map((img, i) => (
                <div key={i} style={{ position: 'relative', borderRadius: 8, overflow: 'hidden', border: '1px solid #E4DDD3' }}>
                  <img src={img} alt={`Product ${i + 1}`} style={{ width: '100%', height: 84, objectFit: 'cover', display: 'block' }} />
                  {i === 0 && (
                    <span style={{
                      position: 'absolute', top: 4, left: 4, backgroundColor: '#BE864B', color: 'white',
                      fontSize: 8, fontWeight: 800, padding: '2px 5px', borderRadius: 3,
                    }}>
                      COVER
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => setImages(prev => prev.filter((_, idx) => idx !== i))}
                    style={{
                      position: 'absolute', top: 4, right: 4, width: 20, height: 20, borderRadius: '50%',
                      backgroundColor: 'rgba(0,0,0,0.6)', border: 'none', color: 'white',
                      display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer',
                    }}
                  >
                    <X size={11} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Error */}
        {error && (
          <div style={{
            padding: '10px 14px', backgroundColor: '#FEF2F2',
            border: '1px solid #FECACA', borderRadius: 8,
            fontSize: 13, color: '#DC2626', fontWeight: 500,
          }}>
            {error}
          </div>
        )}

        {/* Actions */}
        <div style={{ display: 'flex', gap: 12 }}>
          <button
            onClick={handleSave}
            disabled={saving}
            style={{
              flex: 1, padding: '13px',
              background: saving ? '#E4DDD3' : 'linear-gradient(90deg, #9A662F 0%, #D09A5F 100%)',
              color: 'white', border: 'none', borderRadius: 8,
              fontWeight: 700, fontSize: 13,
              cursor: saving ? 'not-allowed' : 'pointer',
              fontFamily: 'Inter, sans-serif',
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
            }}
          >
            {saving && <Spinner size={14} color="white" />}
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
          <button
            onClick={() => navigate('/vendor/products')}
            style={{
              padding: '13px 20px', backgroundColor: 'white',
              color: '#7F766B', border: '1px solid #E4DDD3',
              borderRadius: 8, fontWeight: 600, fontSize: 13,
              cursor: 'pointer', fontFamily: 'Inter, sans-serif',
            }}
          >
            Cancel
          </button>
        </div>
      </div>
    </VendorLayout>
  )
}