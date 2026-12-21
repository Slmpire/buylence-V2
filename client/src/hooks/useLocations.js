import { useState, useEffect, useCallback } from 'react'
import api from '../lib/axios'
import { KNOWN_LOCATIONS } from '../lib/geo'

// Shared between every component that uses the hook
let cache = null
let inflight = null

function enrichWithKnownCoords(list) {
  return list.map(l => {
    if (l.latitude != null && l.longitude != null) return l
    const match = KNOWN_LOCATIONS.find(k => k.name.toLowerCase() === String(l.name || '').toLowerCase())
    return match ? { ...l, latitude: match.latitude, longitude: match.longitude } : l
  })
}

function load() {
  if (cache) return Promise.resolve(cache)
  if (!inflight) {
    inflight = api.get('/locations', { silent: true })
      .then(res => {
        const rows = res.data.locations?.length ? enrichWithKnownCoords(res.data.locations) : KNOWN_LOCATIONS
        cache = rows
        return cache
      })
      .catch(() => KNOWN_LOCATIONS)
      .finally(() => { inflight = null })
  }
  return inflight
}

export default function useLocations() {
  const [locations, setLocations] = useState(cache || KNOWN_LOCATIONS)
  const [loading, setLoading] = useState(!cache)

  useEffect(() => {
    let alive = true
    load().then(list => {
      if (alive) {
        setLocations(list)
        setLoading(false)
      }
    })
    return () => { alive = false }
  }, [])

  // Forget the cache and fetch again (used by the admin screen after changes)
  const refresh = useCallback(async () => {
    cache = null
    setLoading(true)
    const list = await load()
    setLocations(list)
    setLoading(false)
  }, [])

  return { locations, loading, refresh }
}
