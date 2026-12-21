import { useState, useMemo, useEffect } from 'react'
import { MapPin, Crosshair, CheckCircle2, Map as MapIcon, X, ChevronDown, ChevronUp } from 'lucide-react'
import useLocations from '../../hooks/useLocations'
import {
  getVerifiedCurrentLocation,
  findNearestKnownLocation,
  reverseGeocode,
  formatDistance,
} from '../../lib/geo'
import InteractiveMap from './InteractiveMap'

const CUSTOM = '__custom__'

// onChange receives: { name, latitude, longitude, custom, verified, accuracy }
export default function LocationPicker({
  value,
  latitude = null,
  longitude = null,
  onChange,
  label = 'DELIVERY LOCATION',
  placeholder = 'Choose a location...',
  allowCustom = true,
  showMapToggle = true,
  defaultMapOpen = false,
  inputStyle = {},
  labelStyle = {},
}) {
  const { locations } = useLocations()
  const [mode, setMode] = useState('list') // 'list' | 'custom'
  const [coords, setCoords] = useState(
    latitude != null && longitude != null ? { latitude, longitude, accuracy: null, verified: true } : null
  )
  const [gpsLoading, setGpsLoading] = useState(false)
  const [gpsStatus, setGpsStatus] = useState('')
  const [gpsError, setGpsError] = useState('')
  const [showMap, setShowMap] = useState(defaultMapOpen)

  const inList = useMemo(() => locations.some(l => l.name === value), [locations, value])

  useEffect(() => {
    if (mode === 'list' && value && !inList && allowCustom) setMode('custom')
  }, [value, inList, mode, allowCustom])

  useEffect(() => {
    if (latitude != null && longitude != null) {
      setCoords(prev => ({
        latitude,
        longitude,
        accuracy: prev?.latitude === latitude && prev?.longitude === longitude ? prev.accuracy : null,
        verified: true,
      }))
    }
  }, [latitude, longitude])

  // Group locations by area (OAU Campus, Ile-Ife (Off-campus), ...)
  const groups = useMemo(() => {
    const map = {}
    locations.forEach(l => {
      const key = l.area || 'Other'
      if (!map[key]) map[key] = []
      map[key].push(l)
    })
    return Object.entries(map)
  }, [locations])

  function handleSelect(e) {
    const v = e.target.value
    setGpsError('')

    if (v === CUSTOM) {
      setMode('custom')
      onChange({ name: '', latitude: coords?.latitude ?? null, longitude: coords?.longitude ?? null, custom: true })
      return
    }

    const loc = locations.find(l => l.name === v)
    const nextCoords = loc?.latitude != null && loc?.longitude != null
      ? { latitude: loc.latitude, longitude: loc.longitude, accuracy: null, verified: true }
      : null
    setCoords(nextCoords)
    onChange({
      name: v,
      latitude: loc?.latitude ?? null,
      longitude: loc?.longitude ?? null,
      custom: false,
      verified: !!nextCoords,
    })
  }

  function handleText(e) {
    onChange({
      name: e.target.value,
      latitude: coords?.latitude ?? null,
      longitude: coords?.longitude ?? null,
      custom: true,
      verified: !!coords,
    })
  }

  function backToList() {
    setMode('list')
    setGpsError('')
    onChange({ name: '', latitude: null, longitude: null, custom: false, verified: false })
    setCoords(null)
  }

  function clearGps() {
    setCoords(null)
    onChange({ name: value, latitude: null, longitude: null, custom: mode === 'custom', verified: false })
  }

  async function useMyLocation() {
    setGpsLoading(true)
    setGpsError('')
    setGpsStatus('Acquiring GPS…')

    try {
      const result = await getVerifiedCurrentLocation(locations, setGpsStatus)
      setCoords({
        latitude: result.latitude,
        longitude: result.longitude,
        accuracy: result.accuracy,
        verified: true,
      })

      const matchedInList = locations.some(l => l.name === result.name)
      setMode(matchedInList ? 'list' : 'custom')

      onChange({
        name: result.name,
        latitude: result.latitude,
        longitude: result.longitude,
        custom: !matchedInList,
        verified: true,
        accuracy: result.accuracy,
      })

      if (showMapToggle) setShowMap(true)
    } catch (err) {
      setGpsError(err.message || 'Could not detect your location. Please select from the list or tap the map.')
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
      matched = locations.some(l => l.name === resolvedName)
    } else {
      const addr = await reverseGeocode(pinned.latitude, pinned.longitude)
      resolvedName = addr || (nearest ? `Near ${nearest.location.name} (${formatDistance(nearest.distanceKm)})` : `Pinned (${pinned.latitude.toFixed(4)}, ${pinned.longitude.toFixed(4)})`)
    }

    setMode(matched ? 'list' : 'custom')
    onChange({
      name: resolvedName,
      latitude: pinned.latitude,
      longitude: pinned.longitude,
      custom: !matched,
      verified: true,
    })
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {label && <label style={labelStyle}>{label}</label>}

      {mode === 'list' ? (
        <select
          value={inList ? value : ''}
          onChange={handleSelect}
          style={{ ...inputStyle, cursor: 'pointer' }}
          onFocus={e => { e.target.style.borderColor = '#BE864B' }}
          onBlur={e => { e.target.style.borderColor = '#E4DDD3' }}
        >
          <option value="">{placeholder}</option>
          {groups.map(([area, list]) => (
            <optgroup key={area} label={area}>
              {list.map(l => <option key={l.id} value={l.name}>{l.name}</option>)}
            </optgroup>
          ))}
          {allowCustom && <option value={CUSTOM}>Type a custom address or landmark…</option>}
        </select>
      ) : (
        <input
          type="text"
          value={value}
          onChange={handleText}
          placeholder="Type address, hostel, street or landmark (e.g. Mayfair, Road 7)"
          style={inputStyle}
          onFocus={e => { e.target.style.borderColor = '#BE864B' }}
          onBlur={e => { e.target.style.borderColor = '#E4DDD3' }}
        />
      )}

      {/* Always-accessible GPS verification + Map toggle row */}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <button
          type="button"
          onClick={useMyLocation}
          disabled={gpsLoading}
          style={{
            display: 'inline-flex', alignItems: 'center', gap: 6,
            padding: '7px 12px', borderRadius: 8,
            border: '1.5px solid #BE864B',
            backgroundColor: gpsLoading ? '#F7F4EF' : '#FFF8F2',
            fontSize: 12, fontWeight: 700, color: '#9A5B1A',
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
              padding: '7px 11px', borderRadius: 8,
              border: '1px solid #E4DDD3', backgroundColor: 'white',
              fontSize: 12, fontWeight: 600, color: '#5A5550',
              cursor: 'pointer', fontFamily: 'Inter, sans-serif',
            }}
          >
            <MapIcon size={13} color="#BE864B" />
            {showMap ? 'Hide map' : 'Pin on map'}
            {showMap ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
          </button>
        )}

        {mode === 'custom' && (
          <button
            type="button"
            onClick={backToList}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 4,
              background: 'none', border: 'none', cursor: 'pointer',
              fontSize: 12, fontWeight: 700, color: '#BE864B',
              fontFamily: 'Inter, sans-serif', padding: '4px 2px',
            }}
          >
            <MapPin size={12} /> Choose from list
          </button>
        )}
      </div>

      {/* Verified GPS pill */}
      {coords && (
        <div style={{
          display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap',
          backgroundColor: '#F0FDF4', border: '1px solid #BBF7D0',
          borderRadius: 8, padding: '6px 10px', width: 'fit-content',
          fontSize: 11, color: '#166534', fontWeight: 600,
        }}>
          <CheckCircle2 size={13} />
          <span>
            Location verified ({coords.latitude.toFixed(4)}, {coords.longitude.toFixed(4)})
            {coords.accuracy ? ` · ±${coords.accuracy}m` : ''}
          </span>
          <button
            type="button"
            onClick={clearGps}
            aria-label="Clear coordinates"
            style={{ background: 'none', border: 'none', cursor: 'pointer', display: 'flex', padding: 0, color: '#166534' }}
          >
            <X size={12} />
          </button>
        </div>
      )}

      {gpsError && (
        <p style={{ fontSize: 11, color: '#B53B2F', margin: 0, lineHeight: 1.5 }}>{gpsError}</p>
      )}

      {/* Interactive OAU / Ile-Ife Map */}
      {showMap && (
        <div style={{ marginTop: 4 }}>
          <InteractiveMap
            userLocation={coords ? { ...coords, name: value } : null}
            onPickCoords={handleMapPin}
            onRequestGps={useMyLocation}
            gpsLoading={gpsLoading}
            height={220}
          />
        </div>
      )}
    </div>
  )
}
