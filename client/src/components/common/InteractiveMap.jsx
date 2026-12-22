import { useState, useEffect, useRef, useMemo } from 'react'
import { MapPin, Crosshair, ExternalLink, Layers, Package } from 'lucide-react'
import { OAU_CENTER, formatDistance } from '../../lib/geo'

const GOOGLE_MAPS_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim()

let googleMapsLoaderPromise = null
function loadGoogleMapsSdk(apiKey) {
  if (!apiKey) return Promise.reject(new Error('No Google Maps API key'))
  if (typeof window !== 'undefined' && window.google?.maps) {
    return Promise.resolve(window.google.maps)
  }
  if (googleMapsLoaderPromise) return googleMapsLoaderPromise

  googleMapsLoaderPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&libraries=places`
    script.async = true
    script.defer = true
    script.onload = () => {
      if (window.google?.maps) resolve(window.google.maps)
      else reject(new Error('Google Maps SDK loaded without google.maps'))
    }
    script.onerror = () => {
      googleMapsLoaderPromise = null
      reject(new Error('Failed to load Google Maps JS SDK'))
    }
    document.head.appendChild(script)
  })
  return googleMapsLoaderPromise
}

/**
 * Google Maps powered map component for OAU Campus & Ile-Ife:
 *  - Mode 1 (VITE_GOOGLE_MAPS_API_KEY set): Full interactive Google Maps JS API
 *    with draggable pin, click-to-pin, and clickable pickup hub markers.
 *  - Mode 2 (Zero-key free fallback): Official Google Maps Embed iframe centered
 *    precisely on the selected location / pickup hub, with Road/Satellite toggle,
 *    one-tap GPS button, hub quick-focus pills, and "Open in Google Maps".
 */
export default function InteractiveMap({
  userLocation = null,
  pickupPoints = [],
  selectedPickupId = null,
  closestPickupId = null,
  onSelectPickup = null,
  onPickCoords = null,
  onRequestGps = null,
  gpsLoading = false,
  height = 250,
}) {
  const [mapType, setMapType] = useState('roadmap') // 'roadmap' | 'satellite'
  const [sdkReady, setSdkReady] = useState(false)
  const [sdkFailed, setSdkFailed] = useState(!GOOGLE_MAPS_KEY)

  const mapDivRef = useRef(null)
  const mapInstanceRef = useRef(null)
  const userMarkerRef = useRef(null)
  const hubMarkersRef = useRef([])

  const selectedPickup = useMemo(
    () => pickupPoints.find(p => p.id === selectedPickupId || p.code === selectedPickupId) || null,
    [pickupPoints, selectedPickupId]
  )

  const focusPoint = useMemo(() => {
    // When pickup points are shown and one is selected, focus on it (or user if no hub selected)
    if (selectedPickup?.latitude != null && selectedPickup?.longitude != null) {
      return {
        latitude: selectedPickup.latitude,
        longitude: selectedPickup.longitude,
        label: selectedPickup.name,
        zoom: 16,
      }
    }
    if (userLocation?.latitude != null && userLocation?.longitude != null) {
      return {
        latitude: userLocation.latitude,
        longitude: userLocation.longitude,
        label: userLocation.name || 'Selected Location',
        zoom: 16,
      }
    }
    if (userLocation?.name && String(userLocation.name).trim()) {
      return {
        latitude: OAU_CENTER.latitude,
        longitude: OAU_CENTER.longitude,
        query: `${userLocation.name}, OAU Ile-Ife, Nigeria`,
        label: userLocation.name,
        zoom: 15,
      }
    }
    return {
      latitude: OAU_CENTER.latitude,
      longitude: OAU_CENTER.longitude,
      label: 'Obafemi Awolowo University, Ile-Ife',
      zoom: 15,
    }
  }, [selectedPickup, userLocation])

  // Load Google Maps JS SDK when an API key is configured
  useEffect(() => {
    if (!GOOGLE_MAPS_KEY) return
    let mounted = true
    loadGoogleMapsSdk(GOOGLE_MAPS_KEY)
      .then(() => { if (mounted) setSdkReady(true) })
      .catch(() => { if (mounted) setSdkFailed(true) })
    return () => { mounted = false }
  }, [])

  // Initialize & sync interactive Google Maps JS instance
  useEffect(() => {
    if (!sdkReady || sdkFailed || !mapDivRef.current || !window.google?.maps) return
    const gmaps = window.google.maps

    if (!mapInstanceRef.current) {
      mapInstanceRef.current = new gmaps.Map(mapDivRef.current, {
        center: { lat: focusPoint.latitude, lng: focusPoint.longitude },
        zoom: focusPoint.zoom,
        mapTypeId: mapType === 'satellite' ? 'hybrid' : 'roadmap',
        mapTypeControl: false,
        streetViewControl: false,
        fullscreenControl: true,
        zoomControl: true,
      })

      if (onPickCoords) {
        mapInstanceRef.current.addListener('click', (e) => {
          if (!e.latLng) return
          onPickCoords({
            latitude: Number(e.latLng.lat().toFixed(6)),
            longitude: Number(e.latLng.lng().toFixed(6)),
          })
        })
      }
    }

    const map = mapInstanceRef.current
    map.setMapTypeId(mapType === 'satellite' ? 'hybrid' : 'roadmap')
    map.panTo({ lat: focusPoint.latitude, lng: focusPoint.longitude })

    // User location draggable pin
    if (userLocation?.latitude != null && userLocation?.longitude != null) {
      const pos = { lat: userLocation.latitude, lng: userLocation.longitude }
      if (!userMarkerRef.current) {
        userMarkerRef.current = new gmaps.Marker({
          position: pos,
          map,
          title: userLocation.name || 'Your Location',
          draggable: Boolean(onPickCoords),
        })
        if (onPickCoords) {
          userMarkerRef.current.addListener('dragend', (e) => {
            if (!e.latLng) return
            onPickCoords({
              latitude: Number(e.latLng.lat().toFixed(6)),
              longitude: Number(e.latLng.lng().toFixed(6)),
            })
          })
        }
      } else {
        userMarkerRef.current.setPosition(pos)
        userMarkerRef.current.setMap(map)
      }
    } else if (userMarkerRef.current) {
      userMarkerRef.current.setMap(null)
    }

    // Clear and re-render pickup hub markers
    hubMarkersRef.current.forEach(m => m.setMap(null))
    hubMarkersRef.current = pickupPoints
      .filter(pt => pt.latitude != null && pt.longitude != null)
      .map(pt => {
        const isSel = selectedPickupId && (pt.id === selectedPickupId || pt.code === selectedPickupId)
        const isClosest = closestPickupId && (pt.id === closestPickupId || pt.code === closestPickupId)
        const marker = new gmaps.Marker({
          position: { lat: pt.latitude, lng: pt.longitude },
          map,
          title: `${pt.name} (₦${pt.bulkFee})`,
          label: {
            text: isSel ? '★' : isClosest ? '●' : 'P',
            color: 'white',
            fontWeight: 'bold',
            fontSize: '11px',
          },
        })
        marker.addListener('click', () => {
          if (onSelectPickup) onSelectPickup(pt)
        })
        return marker
      })
  }, [sdkReady, sdkFailed, focusPoint, userLocation, pickupPoints, selectedPickupId, closestPickupId, mapType, onPickCoords, onSelectPickup])

  const embedQuery = focusPoint.query
    ? encodeURIComponent(focusPoint.query)
    : `${focusPoint.latitude},${focusPoint.longitude}`
  const embedType = mapType === 'satellite' ? 'k' : 'm'
  const embedSrc = `https://maps.google.com/maps?q=${embedQuery}&t=${embedType}&z=${focusPoint.zoom}&ie=UTF8&iwloc=&output=embed`
  const externalMapsUrl = `https://www.google.com/maps/search/?api=1&query=${embedQuery}`

  return (
    <div style={{
      borderRadius: 12,
      overflow: 'hidden',
      border: '1.5px solid #E4DDD3',
      backgroundColor: '#F3EFE9',
      fontFamily: 'Inter, sans-serif',
    }}>
      {/* Top Google Maps bar */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 8,
        padding: '8px 12px',
        backgroundColor: '#FFFFFF',
        borderBottom: '1px solid #EAE3D9',
        flexWrap: 'wrap',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
          <MapPin size={14} color="#EA4335" style={{ flexShrink: 0 }} />
          <span style={{
            fontSize: 12,
            fontWeight: 700,
            color: '#1D1D1D',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}>
            {focusPoint.label}
          </span>
          {selectedPickup?.distanceKm != null && (
            <span style={{
              fontSize: 10,
              fontWeight: 800,
              backgroundColor: '#DCFCE7',
              color: '#166534',
              padding: '2px 7px',
              borderRadius: 999,
              flexShrink: 0,
            }}>
              {formatDistance(selectedPickup.distanceKm)} away
            </span>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
          <button
            type="button"
            onClick={() => setMapType(t => t === 'roadmap' ? 'satellite' : 'roadmap')}
            title="Switch Road / Satellite view"
            style={barBtn}
          >
            <Layers size={12} />
            {mapType === 'satellite' ? 'Road' : 'Satellite'}
          </button>

          {onRequestGps && (
            <button
              type="button"
              onClick={onRequestGps}
              disabled={gpsLoading}
              title="Use my current GPS location"
              style={{
                ...barBtn,
                borderColor: '#BE6B1A',
                color: '#9A5412',
                backgroundColor: '#FFF8F2',
                opacity: gpsLoading ? 0.6 : 1,
              }}
            >
              <Crosshair size={12} />
              {gpsLoading ? 'Locating…' : 'Locate Me'}
            </button>
          )}

          <a
            href={externalMapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            style={{ ...barBtn, textDecoration: 'none' }}
          >
            <ExternalLink size={12} />
            Google Maps
          </a>
        </div>
      </div>

      {/* Map viewport */}
      <div style={{ position: 'relative', width: '100%', height }}>
        {sdkReady && !sdkFailed ? (
          <div ref={mapDivRef} style={{ width: '100%', height: '100%' }} />
        ) : (
          <iframe
            title={`Google Map — ${focusPoint.label}`}
            src={embedSrc}
            width="100%"
            height="100%"
            style={{ border: 0, display: 'block' }}
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
            allowFullScreen
          />
        )}
      </div>

      {/* Interactive hub quick-focus bar when pickupPoints are passed */}
      {pickupPoints.length > 0 && onSelectPickup && (
        <div style={{
          padding: '8px 10px',
          backgroundColor: '#FAF8F5',
          borderTop: '1px solid #EAE3D9',
          display: 'flex',
          gap: 6,
          overflowX: 'auto',
          scrollbarWidth: 'none',
        }}>
          {pickupPoints.map(pt => {
            const key = pt.id || pt.code
            const isSel = selectedPickupId === key || selectedPickupId === pt.code || selectedPickupId === pt.id
            const isClosest = closestPickupId && (pt.id === closestPickupId || pt.code === closestPickupId)
            return (
              <button
                key={key}
                type="button"
                onClick={() => onSelectPickup(pt)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  padding: '5px 10px',
                  borderRadius: 999,
                  border: `1px solid ${isSel ? '#16A34A' : '#E4DDD3'}`,
                  backgroundColor: isSel ? '#16A34A' : 'white',
                  color: isSel ? 'white' : '#39332E',
                  fontSize: 10.5,
                  fontWeight: 700,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  flexShrink: 0,
                  fontFamily: 'Inter, sans-serif',
                }}
              >
                <Package size={11} />
                {pt.name.replace(/ Central.*| Hub| Junction.*/i, '')}
                {isClosest ? ' ★' : ''}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

const barBtn = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 4,
  padding: '4px 9px',
  borderRadius: 6,
  border: '1px solid #E4DDD3',
  backgroundColor: 'white',
  color: '#39332E',
  fontSize: 11,
  fontWeight: 700,
  cursor: 'pointer',
  fontFamily: 'Inter, sans-serif',
}
