import { useState, useMemo, useEffect, useRef } from 'react'
import { MapPin, Crosshair, CheckCircle2, Map as MapIcon, X, ChevronDown, ChevronUp, Search } from 'lucide-react'
import useLocations, { groupLocationsByArea } from '../../hooks/useLocations'
import {
  getVerifiedCurrentLocation,
  findNearestKnownLocation,
  reverseGeocode,
  searchRemotePlaces,
  formatDistance,
} from '../../lib/geo'
import InteractiveMap from './InteractiveMap'

const QUICK_PLACES = ['Awo Hall', 'Moremi Hall', 'Fajuyi Hall', 'SUB', 'Mayfair', 'Main Gate']
const CUSTOM_VALUE = '__CUSTOM__'

/**
 * Versatile LocationPicker:
 *  - variant="dropdown": Clean grouped <select> dropdown (OAU Campus & Ile-Ife Off-Campus)
 *    with an "Other (type custom address)" option that unlocks free typing, PLUS one-tap GPS
 *    and Google Maps preview. Ideal for Checkout!
 *  - variant="search" (default): Free-typing combobox with instant campus + map suggestions,
 *    one-tap GPS and Google Maps preview.
 *
 * onChange receives: { name, latitude, longitude, custom, verified, accuracy }
 */
export default function LocationPicker({
  value = '',
  latitude = null,
  longitude = null,
  onChange,
  variant = 'search',
  label = 'DELIVERY LOCATION',
  placeholder = 'Type any hall, hostel, street or landmark (e.g. Awo Hall, Mayfair)...',
  showMapToggle = true,
  defaultMapOpen = false,
  inputStyle = {},
  labelStyle = {},
}) {
  const { locations, groups } = useLocations()
  const safeGroups = useMemo(
    () => (Array.isArray(groups) && groups.length > 0 ? groups : groupLocationsByArea(locations)),
    [groups, locations]
  )
  const wrapperRef = useRef(null)

  const [coords, setCoords] = useState(
    latitude != null && longitude != null ? { latitude, longitude, accuracy: null, verified: true } : null
  )
  const [openDropdown, setOpenDropdown] = useState(false)
  const [customMode, setCustomMode] = useState(false)
  const [remoteMatches, setRemoteMatches] = useState([])
  const [searchingRemote, setSearchingRemote] = useState(false)
  const [gpsLoading, setGpsLoading] = useState(false)
  const [gpsStatus, setGpsStatus] = useState('')
  const [gpsError, setGpsError] = useState('')
  const [showMap, setShowMap] = useState(defaultMapOpen)

  // Check if current value matches a known dropdown option
  const matchedOption = useMemo(
    () => locations.find(l => l.name.toLowerCase() === String(value || '').trim().toLowerCase()) || null,
    [locations, value]
  )

  const selectValue = customMode
    ? CUSTOM_VALUE
    : matchedOption
      ? matchedOption.name
      : value && String(value).trim()
        ? CUSTOM_VALUE
        : ''

  useEffect(() => {
    if (latitude != null && longitude != null) {
      setCoords(prev => ({
        latitude,
        longitude,
        accuracy: prev?.latitude === latitude && prev?.longitude === longitude ? prev.accuracy : null,
        verified: true,
      }))
    } else if (latitude === null && longitude === null) {
      setCoords(null)
    }
  }, [latitude, longitude])

  // Close autocomplete suggestions on outside click
  useEffect(() => {
    function handleOutside(e) {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setOpenDropdown(false)
      }
    }
    document.addEventListener('mousedown', handleOutside)
    return () => document.removeEventListener('mousedown', handleOutside)
  }, [])

  // Local campus & Ile-Ife matches as user types
  const localMatches = useMemo(() => {
    const q = String(value || '').trim().toLowerCase()
    if (!q) return locations.slice(0, 10)
    return locations
      .filter(l =>
        l.name.toLowerCase().includes(q) ||
        (l.area || '').toLowerCase().includes(q)
      )
      .slice(0, 8)
  }, [locations, value])

  // Debounced remote search for custom off-campus streets
  useEffect(() => {
    const q = String(value || '').trim()
    if (!openDropdown || q.length < 3 || localMatches.some(l => l.name.toLowerCase() === q.toLowerCase())) {
      setRemoteMatches([])
      setSearchingRemote(false)
      return
    }

    let alive = true
    setSearchingRemote(true)
    const timer = setTimeout(async () => {
      const results = await searchRemotePlaces(q)
      if (!alive) return
      const localNames = new Set(localMatches.map(l => l.name.toLowerCase()))
      setRemoteMatches(results.filter(r => !localNames.has(r.name.toLowerCase())))
      setSearchingRemote(false)
    }, 380)

    return () => { alive = false; clearTimeout(timer) }
  }, [value, openDropdown, localMatches])

  function handleSelectChange(e) {
    const picked = e.target.value
    setGpsError('')
    if (picked === CUSTOM_VALUE) {
      setCustomMode(true)
      setCoords(null)
      onChange({ name: '', latitude: null, longitude: null, custom: true, verified: false })
      return
    }
    setCustomMode(false)
    if (!picked) {
      setCoords(null)
      onChange({ name: '', latitude: null, longitude: null, custom: false, verified: false })
      return
    }
    const loc = locations.find(l => l.name === picked)
    if (loc) pickSuggestion(loc)
  }

  function pickSuggestion(loc) {
    setGpsError('')
    setCustomMode(false)
    const nextCoords = loc.latitude != null && loc.longitude != null
      ? { latitude: loc.latitude, longitude: loc.longitude, accuracy: null, verified: true }
      : null
    setCoords(nextCoords)
    setOpenDropdown(false)
    onChange({
      name: loc.name,
      latitude: loc.latitude ?? null,
      longitude: loc.longitude ?? null,
      custom: !!loc.remote,
      verified: !!nextCoords,
    })
  }

  function handleTextChange(e) {
    const text = e.target.value
    setGpsError('')
    setOpenDropdown(true)

    const exact = locations.find(l => l.name.toLowerCase() === text.trim().toLowerCase())
    if (exact && exact.latitude != null && exact.longitude != null) {
      setCoords({ latitude: exact.latitude, longitude: exact.longitude, accuracy: null, verified: true })
      onChange({
        name: exact.name,
        latitude: exact.latitude,
        longitude: exact.longitude,
        custom: false,
        verified: true,
      })
    } else {
      setCoords(null)
      onChange({
        name: text,
        latitude: null,
        longitude: null,
        custom: true,
        verified: false,
      })
    }
  }

  function handleQuickPick(shortName) {
    const match = locations.find(l => l.name.toLowerCase().includes(shortName.toLowerCase()))
    if (match) pickSuggestion(match)
    else {
      onChange({ name: shortName, latitude: null, longitude: null, custom: true, verified: false })
    }
  }

  async function useMyLocation() {
    setGpsLoading(true)
    setGpsError('')
    setGpsStatus('Requesting location access…')
    setOpenDropdown(false)

    try {
      const result = await getVerifiedCurrentLocation(locations, setGpsStatus)
      setCoords({
        latitude: result.latitude,
        longitude: result.longitude,
        accuracy: result.accuracy,
        verified: true,
      })
      setCustomMode(!result.matchedLocation)

      onChange({
        name: result.name,
        latitude: result.latitude,
        longitude: result.longitude,
        custom: !result.matchedLocation,
        verified: true,
        accuracy: result.accuracy,
      })

      if (showMapToggle) setShowMap(true)
    } catch (err) {
      setGpsError(err.message || 'Could not detect your location. Please choose from the dropdown or type your address.')
    } finally {
      setGpsLoading(false)
      setGpsStatus('')
    }
  }

  async function handleMapPin(pinned) {
    setGpsError('')
    setCoords({ latitude: pinned.latitude, longitude: pinned.longitude, accuracy: 10, verified: true })

    const nearest = findNearestKnownLocation(pinned, locations)
    let resolvedName = value
    let matched = false

    if (nearest && nearest.distanceKm <= 0.25) {
      resolvedName = nearest.location.name
      matched = true
      setCustomMode(false)
    } else {
      setCustomMode(true)
      const addr = await reverseGeocode(pinned.latitude, pinned.longitude)
      resolvedName = addr || (nearest
        ? `Near ${nearest.location.name} (${formatDistance(nearest.distanceKm)})`
        : `Pinned (${pinned.latitude.toFixed(4)}, ${pinned.longitude.toFixed(4)})`)
    }

    onChange({
      name: resolvedName,
      latitude: pinned.latitude,
      longitude: pinned.longitude,
      custom: !matched,
      verified: true,
    })
  }

  function clearInput() {
    setCoords(null)
    setGpsError('')
    onChange({ name: '', latitude: null, longitude: null, custom: true, verified: false })
    setOpenDropdown(true)
  }

  const showFreeInput = variant !== 'dropdown' || selectValue === CUSTOM_VALUE

  return (
    <div ref={wrapperRef} style={{ display: 'flex', flexDirection: 'column', gap: 8, position: 'relative' }}>
      {label && <label style={labelStyle}>{label}</label>}

      {/* Dropdown mode: Clean grouped <select> for Checkout */}
      {variant === 'dropdown' && (
        <div style={{ position: 'relative' }}>
          <MapPin
            size={14}
            color="#BE6B1A"
            style={{
              position: 'absolute', left: 12, top: '50%',
              transform: 'translateY(-50%)', pointerEvents: 'none',
            }}
          />
          <select
            value={selectValue}
            onChange={handleSelectChange}
            onFocus={e => { e.target.style.borderColor = '#BE6B1A' }}
            onBlur={e => { e.target.style.borderColor = '#E4DDD3' }}
            style={{
              ...inputStyle,
              paddingLeft: 34,
              cursor: 'pointer',
              fontWeight: selectValue ? 600 : 500,
            }}
          >
            <option value="">— Select your hall, landmark or area —</option>
            {safeGroups.map(group => (
              <optgroup key={group.area} label={group.area}>
                {group.items.map(loc => (
                  <option key={loc.id || loc.name} value={loc.name}>
                    {loc.name}
                  </option>
                ))}
              </optgroup>
            ))}
            <option value={CUSTOM_VALUE}>✏️ Other — Type a custom address or GPS location</option>
          </select>
        </div>
      )}

      {/* Free-typing combobox input (shown in search mode OR when "Other" is chosen in dropdown mode) */}
      {showFreeInput && (
        <div style={{ position: 'relative' }}>
          <Search
            size={14}
            color="#9C9488"
            style={{
              position: 'absolute', left: 12, top: '50%',
              transform: 'translateY(-50%)', pointerEvents: 'none',
            }}
          />
          <input
            type="text"
            value={value}
            onChange={handleTextChange}
            onFocus={e => {
              setOpenDropdown(true)
              e.target.style.borderColor = '#BE6B1A'
            }}
            onBlur={e => { e.target.style.borderColor = '#E4DDD3' }}
            placeholder={placeholder}
            autoComplete="off"
            style={{
              ...inputStyle,
              paddingLeft: 34,
              paddingRight: value ? 34 : 12,
            }}
          />
          {value && (
            <button
              type="button"
              onClick={clearInput}
              aria-label="Clear location"
              style={{
                position: 'absolute', right: 10, top: '50%',
                transform: 'translateY(-50%)',
                background: 'none', border: 'none', cursor: 'pointer',
                color: '#9C9488', display: 'flex', padding: 2,
              }}
            >
              <X size={14} />
            </button>
          )}

          {/* Autocomplete dropdown */}
          {openDropdown && (localMatches.length > 0 || remoteMatches.length > 0 || searchingRemote) && (
            <div style={{
              position: 'absolute', top: 'calc(100% + 4px)', left: 0, right: 0,
              zIndex: 80, backgroundColor: 'white',
              border: '1px solid #E4DDD3', borderRadius: 10,
              boxShadow: '0 10px 30px rgba(0,0,0,0.12)',
              maxHeight: 230, overflowY: 'auto',
            }}>
              {localMatches.map(loc => (
                <button
                  key={loc.id || loc.name}
                  type="button"
                  onMouseDown={e => { e.preventDefault(); pickSuggestion(loc) }}
                  style={{
                    width: '100%', textAlign: 'left', padding: '9px 12px',
                    background: 'none', border: 'none', borderBottom: '1px solid #F5F1EB',
                    cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8,
                    fontFamily: 'Inter, sans-serif',
                  }}
                >
                  <MapPin size={13} color="#BE6B1A" style={{ flexShrink: 0 }} />
                  <div style={{ minWidth: 0 }}>
                    <p style={{ fontSize: 12.5, fontWeight: 700, color: '#1D1D1D', margin: 0 }}>{loc.name}</p>
                    <p style={{ fontSize: 10.5, color: '#8C8479', margin: 0 }}>{loc.area}</p>
                  </div>
                </button>
              ))}

              {remoteMatches.map(loc => (
                <button
                  key={loc.id}
                  type="button"
                  onMouseDown={e => { e.preventDefault(); pickSuggestion(loc) }}
                  style={{
                    width: '100%', textAlign: 'left', padding: '9px 12px',
                    background: '#FAF8F5', border: 'none', borderBottom: '1px solid #F0EAE0',
                    cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8,
                    fontFamily: 'Inter, sans-serif',
                  }}
                >
                  <MapPin size={13} color="#2563EB" style={{ flexShrink: 0 }} />
                  <div style={{ minWidth: 0 }}>
                    <p style={{ fontSize: 12.5, fontWeight: 700, color: '#1D1D1D', margin: 0 }}>{loc.name}</p>
                    <p style={{ fontSize: 10.5, color: '#7F766B', margin: 0 }}>{loc.area} · Map match</p>
                  </div>
                </button>
              ))}

              {searchingRemote && (
                <p style={{ fontSize: 11, color: '#9C9488', padding: '8px 12px', margin: 0 }}>
                  Searching Ile-Ife places…
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {/* Quick popular place chips (in search mode) */}
      {variant !== 'dropdown' && (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {QUICK_PLACES.map(place => {
            const active = String(value || '').toLowerCase().includes(place.toLowerCase())
            return (
              <button
                key={place}
                type="button"
                onClick={() => handleQuickPick(place)}
                style={{
                  padding: '4px 9px', borderRadius: 999,
                  border: `1px solid ${active ? '#BE6B1A' : '#E4DDD3'}`,
                  backgroundColor: active ? '#FFF3E4' : '#FAF8F5',
                  color: active ? '#9A5412' : '#6E665C',
                  fontSize: 10.5, fontWeight: 700, cursor: 'pointer',
                  fontFamily: 'Inter, sans-serif',
                }}
              >
                {place}
              </button>
            )
          })}
        </div>
      )}

      {/* GPS + Google Map controls */}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <button
          type="button"
          onClick={useMyLocation}
          disabled={gpsLoading}
          style={{
            display: 'inline-flex', alignItems: 'center', gap: 6,
            padding: '8px 12px', borderRadius: 8,
            border: '1.5px solid #BE6B1A',
            backgroundColor: gpsLoading ? '#F7F4EF' : '#FFF8F2',
            fontSize: 12, fontWeight: 700, color: '#9A5412',
            cursor: gpsLoading ? 'not-allowed' : 'pointer',
            fontFamily: 'Inter, sans-serif',
          }}
        >
          <Crosshair size={13} />
          {gpsLoading ? (gpsStatus || 'Locating…') : 'Use my current location'}
        </button>

        {showMapToggle && (
          <button
            type="button"
            onClick={() => setShowMap(s => !s)}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 5,
              padding: '8px 11px', borderRadius: 8,
              border: '1px solid #E4DDD3', backgroundColor: 'white',
              fontSize: 12, fontWeight: 600, color: '#5A5550',
              cursor: 'pointer', fontFamily: 'Inter, sans-serif',
            }}
          >
            <MapIcon size={13} color="#BE6B1A" />
            {showMap ? 'Hide Google Map' : 'View on Google Map'}
            {showMap ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
          </button>
        )}
      </div>

      {/* Verified coordinates indicator */}
      {coords && (
        <div style={{
          display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap',
          backgroundColor: '#F0FDF4', border: '1px solid #BBF7D0',
          borderRadius: 8, padding: '6px 10px', width: 'fit-content',
          fontSize: 11, color: '#166534', fontWeight: 600,
        }}>
          <CheckCircle2 size={13} />
          <span>
            Location pinned ({coords.latitude.toFixed(4)}, {coords.longitude.toFixed(4)})
            {coords.accuracy ? ` · ±${coords.accuracy}m` : ''}
          </span>
          <button
            type="button"
            onClick={() => {
              setCoords(null)
              onChange({ name: value, latitude: null, longitude: null, custom: true, verified: false })
            }}
            aria-label="Clear pin"
            style={{ background: 'none', border: 'none', cursor: 'pointer', display: 'flex', padding: 0, color: '#166534' }}
          >
            <X size={12} />
          </button>
        </div>
      )}

      {gpsError && (
        <div style={{
          backgroundColor: '#FEF2F2', border: '1px solid #FECACA',
          borderRadius: 8, padding: '8px 10px',
          fontSize: 11.5, color: '#B91C1C', lineHeight: 1.5,
        }}>
          {gpsError}
        </div>
      )}

      {/* Google Maps preview */}
      {showMap && (
        <div style={{ marginTop: 4 }}>
          <InteractiveMap
            userLocation={coords ? { ...coords, name: value } : value ? { name: value } : null}
            onPickCoords={handleMapPin}
            onRequestGps={useMyLocation}
            gpsLoading={gpsLoading}
            height={230}
          />
        </div>
      )}
    </div>
  )
}
