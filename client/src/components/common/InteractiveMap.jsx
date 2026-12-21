import { useState, useRef, useMemo } from 'react'
import { MapPin, Plus, Minus, Crosshair, Package } from 'lucide-react'
import { OAU_CENTER, formatDistance } from '../../lib/geo'

const TILE_SIZE = 256

// Standard Web Mercator projection (matches OpenStreetMap tile grid exactly)
function latLngToWorld(lat, lng, zoom) {
  const scale = TILE_SIZE * Math.pow(2, zoom)
  const x = ((lng + 180) / 360) * scale
  const sinLat = Math.sin((lat * Math.PI) / 180)
  const y = (0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI)) * scale
  return { x, y }
}

function worldToLatLng(x, y, zoom) {
  const scale = TILE_SIZE * Math.pow(2, zoom)
  const lng = (x / scale) * 360 - 180
  const n = Math.PI - (2 * Math.PI * y) / scale
  const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)))
  return { latitude: Number(lat.toFixed(6)), longitude: Number(lng.toFixed(6)) }
}

/**
 * Zero-dependency interactive OpenStreetMap map centered on OAU Campus & Ile-Ife.
 *
 * Props:
 *  - userLocation: { latitude, longitude, name?, accuracy? } | null
 *  - pickupPoints: Array<{ id, code, name, latitude, longitude, zone, bulkFee, distanceKm? }>
 *  - selectedPickupId: string | null
 *  - closestPickupId: string | null
 *  - onSelectPickup: (point) => void
 *  - onPickCoords: ({ latitude, longitude }) => void  (enables click-to-drop-pin)
 *  - onRequestGps: () => void
 *  - gpsLoading: boolean
 *  - height: number (default 250)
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
  const containerRef = useRef(null)

  const initialCenter = useMemo(() => {
    if (userLocation?.latitude != null && userLocation?.longitude != null) {
      return { latitude: userLocation.latitude, longitude: userLocation.longitude }
    }
    const sel = pickupPoints.find(p => p.id === selectedPickupId || p.code === selectedPickupId)
    if (sel?.latitude != null && sel?.longitude != null) {
      return { latitude: sel.latitude, longitude: sel.longitude }
    }
    return OAU_CENTER
  }, [userLocation?.latitude, userLocation?.longitude, selectedPickupId])

  const [center, setCenter] = useState(initialCenter)
  const [zoom, setZoom] = useState(pickupPoints.length > 0 ? 14 : 15)
  const [dragState, setDragState] = useState(null)
  const didDragRef = useRef(false)

  // Follow updates when userLocation changes significantly
  const lastTrackedRef = useRef('')
  const trackKey = userLocation?.latitude != null ? `${userLocation.latitude},${userLocation.longitude}` : ''
  if (trackKey && trackKey !== lastTrackedRef.current) {
    lastTrackedRef.current = trackKey
    if (center.latitude !== userLocation.latitude || center.longitude !== userLocation.longitude) {
      setCenter({ latitude: userLocation.latitude, longitude: userLocation.longitude })
    }
  }

  const width = containerRef.current?.clientWidth || 520
  const centerWorld = latLngToWorld(center.latitude, center.longitude, zoom)
  const topLeftX = centerWorld.x - width / 2
  const topLeftY = centerWorld.y - height / 2

  const maxTile = Math.pow(2, zoom)
  const startTileX = Math.floor(topLeftX / TILE_SIZE) - 1
  const endTileX = Math.floor((topLeftX + width) / TILE_SIZE) + 1
  const startTileY = Math.floor(topLeftY / TILE_SIZE) - 1
  const endTileY = Math.floor((topLeftY + height) / TILE_SIZE) + 1

  const tiles = []
  for (let tx = startTileX; tx <= endTileX; tx++) {
    for (let ty = startTileY; ty <= endTileY; ty++) {
      if (ty < 0 || ty >= maxTile) continue
      const wrappedX = ((tx % maxTile) + maxTile) % maxTile
      tiles.push({
        key: `${zoom}-${tx}-${ty}`,
        url: `https://tile.openstreetmap.org/${zoom}/${wrappedX}/${ty}.png`,
        left: tx * TILE_SIZE - topLeftX,
        top: ty * TILE_SIZE - topLeftY,
      })
    }
  }

  function project(lat, lng) {
    const pt = latLngToWorld(lat, lng, zoom)
    return {
      left: pt.x - topLeftX,
      top: pt.y - topLeftY,
    }
  }

  function handlePointerDown(e) {
    if (e.target.closest('button')) return
    didDragRef.current = false
    setDragState({
      startX: e.clientX,
      startY: e.clientY,
      originWorldX: centerWorld.x,
      originWorldY: centerWorld.y,
    })
  }

  function handlePointerMove(e) {
    if (!dragState) return
    const dx = e.clientX - dragState.startX
    const dy = e.clientY - dragState.startY
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) didDragRef.current = true
    const next = worldToLatLng(dragState.originWorldX - dx, dragState.originWorldY - dy, zoom)
    setCenter(next)
  }

  function handlePointerUp(e) {
    if (!dragState) return
    const wasDrag = didDragRef.current
    setDragState(null)

    if (!wasDrag && onPickCoords && containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect()
      const clickX = e.clientX - rect.left
      const clickY = e.clientY - rect.top
      const coords = worldToLatLng(topLeftX + clickX, topLeftY + clickY, zoom)
      onPickCoords(coords)
    }
  }

  const userPos = userLocation?.latitude != null && userLocation?.longitude != null
    ? project(userLocation.latitude, userLocation.longitude)
    : null

  return (
    <div style={{
      borderRadius: 12,
      overflow: 'hidden',
      border: '1.5px solid #E4DDD3',
      backgroundColor: '#EAE4DA',
      position: 'relative',
      userSelect: 'none',
      fontFamily: 'Inter, sans-serif',
    }}>
      <div
        ref={containerRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={() => setDragState(null)}
        style={{
          width: '100%',
          height,
          position: 'relative',
          overflow: 'hidden',
          cursor: dragState ? 'grabbing' : onPickCoords ? 'crosshair' : 'grab',
          touchAction: 'none',
          backgroundImage:
            'radial-gradient(circle at 1px 1px, rgba(140,125,105,0.2) 1px, transparent 0)',
          backgroundSize: '20px 20px',
        }}
      >
        {/* OpenStreetMap tiles */}
        {tiles.map(t => (
          <img
            key={t.key}
            src={t.url}
            alt=""
            draggable={false}
            style={{
              position: 'absolute',
              left: t.left,
              top: t.top,
              width: TILE_SIZE,
              height: TILE_SIZE,
              pointerEvents: 'none',
              display: 'block',
            }}
            onError={e => { e.currentTarget.style.display = 'none' }}
          />
        ))}

        {/* Pickup Point markers */}
        {pickupPoints.map(pt => {
          if (pt.latitude == null || pt.longitude == null) return null
          const pos = project(pt.latitude, pt.longitude)
          const isSelected = selectedPickupId && (pt.id === selectedPickupId || pt.code === selectedPickupId)
          const isClosest = closestPickupId && (pt.id === closestPickupId || pt.code === closestPickupId)

          return (
            <button
              key={pt.id || pt.code}
              type="button"
              onClick={e => {
                e.stopPropagation()
                if (onSelectPickup) onSelectPickup(pt)
                setCenter({ latitude: pt.latitude, longitude: pt.longitude })
              }}
              title={`${pt.name}${pt.distanceKm != null ? ` (${formatDistance(pt.distanceKm)})` : ''}`}
              style={{
                position: 'absolute',
                left: pos.left,
                top: pos.top,
                transform: 'translate(-50%, -100%)',
                zIndex: isSelected ? 25 : isClosest ? 20 : 12,
                background: 'none',
                border: 'none',
                padding: 0,
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
              }}
            >
              <div style={{
                backgroundColor: isSelected ? '#1A1A1A' : isClosest ? '#16A34A' : '#BE6B1A',
                color: 'white',
                borderRadius: 999,
                padding: '4px 8px',
                fontSize: 10,
                fontWeight: 800,
                whiteSpace: 'nowrap',
                display: 'flex',
                alignItems: 'center',
                gap: 4,
                boxShadow: '0 3px 10px rgba(0,0,0,0.28)',
                border: isSelected ? '2px solid #FDBA74' : '2px solid white',
              }}>
                <Package size={11} />
                <span>{pt.name.replace(/ Central.*| Hub| Junction.*/i, '')}</span>
                {pt.distanceKm != null && (
                  <span style={{ opacity: 0.85, fontWeight: 600 }}>· {formatDistance(pt.distanceKm)}</span>
                )}
              </div>
              <div style={{
                width: 0, height: 0,
                borderLeft: '6px solid transparent',
                borderRight: '6px solid transparent',
                borderTop: `7px solid ${isSelected ? '#1A1A1A' : isClosest ? '#16A34A' : '#BE6B1A'}`,
              }} />
            </button>
          )
        })}

        {/* User verified GPS / pinned location marker */}
        {userPos && (
          <div
            style={{
              position: 'absolute',
              left: userPos.left,
              top: userPos.top,
              transform: 'translate(-50%, -50%)',
              zIndex: 30,
              pointerEvents: 'none',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
            }}
          >
            <div style={{
              backgroundColor: '#2563EB',
              color: 'white',
              fontSize: 10,
              fontWeight: 800,
              padding: '3px 8px',
              borderRadius: 999,
              marginBottom: 4,
              whiteSpace: 'nowrap',
              boxShadow: '0 2px 8px rgba(37,99,235,0.4)',
              display: 'flex',
              alignItems: 'center',
              gap: 4,
            }}>
              <MapPin size={10} /> You
            </div>
            <div style={{
              width: 18,
              height: 18,
              borderRadius: '50%',
              backgroundColor: '#2563EB',
              border: '3px solid white',
              boxShadow: '0 0 0 6px rgba(37, 99, 235, 0.25), 0 2px 8px rgba(0,0,0,0.3)',
            }} />
          </div>
        )}

        {/* Zoom & GPS Controls */}
        <div style={{
          position: 'absolute',
          top: 10,
          right: 10,
          zIndex: 40,
          display: 'flex',
          flexDirection: 'column',
          gap: 6,
        }}>
          <button
            type="button"
            onClick={() => setZoom(z => Math.min(18, z + 1))}
            aria-label="Zoom in"
            style={ctrlBtn}
          >
            <Plus size={14} />
          </button>
          <button
            type="button"
            onClick={() => setZoom(z => Math.max(12, z - 1))}
            aria-label="Zoom out"
            style={ctrlBtn}
          >
            <Minus size={14} />
          </button>
          {onRequestGps && (
            <button
              type="button"
              onClick={onRequestGps}
              disabled={gpsLoading}
              title="Use my verified GPS location"
              aria-label="Center on my current location"
              style={{
                ...ctrlBtn,
                color: '#2563EB',
                opacity: gpsLoading ? 0.6 : 1,
              }}
            >
              <Crosshair size={14} />
            </button>
          )}
        </div>

        {/* Bottom hint & OSM attribution */}
        <div style={{
          position: 'absolute',
          bottom: 8,
          left: 8,
          right: 8,
          zIndex: 35,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 8,
          pointerEvents: 'none',
        }}>
          <span style={{
            backgroundColor: 'rgba(255,255,255,0.92)',
            color: '#5A5550',
            fontSize: 10,
            fontWeight: 600,
            padding: '4px 8px',
            borderRadius: 6,
            boxShadow: '0 1px 4px rgba(0,0,0,0.1)',
          }}>
            {onPickCoords
              ? 'Drag to pan · Tap map to refine your pin'
              : 'Tap any Pickup Hub marker to select'}
          </span>
          <span style={{
            backgroundColor: 'rgba(255,255,255,0.82)',
            color: '#7F766B',
            fontSize: 9,
            padding: '2px 6px',
            borderRadius: 4,
          }}>
            © OpenStreetMap
          </span>
        </div>
      </div>
    </div>
  )
}

const ctrlBtn = {
  width: 32,
  height: 32,
  borderRadius: 8,
  border: '1px solid rgba(0,0,0,0.12)',
  backgroundColor: 'white',
  color: '#1D1D1D',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  cursor: 'pointer',
  boxShadow: '0 2px 6px rgba(0,0,0,0.12)',
  padding: 0,
}
