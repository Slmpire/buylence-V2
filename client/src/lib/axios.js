import axios from 'axios'
import { auth, authReady } from './firebase'
import useLoadingStore from '../store/loadingStore'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api',
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 30000, // don't spin forever if the server is asleep or unreachable
})

// Attach Firebase ID token to every request automatically.
// Pass { silent: true } in a request's config to skip the global loader (e.g. polling).
api.interceptors.request.use(async (config) => {
  if (!config.silent) {
    config._tracked = true
    useLoadingStore.getState().start()
  }
  await authReady // wait for Firebase to finish restoring the session before checking currentUser
  const user = auth.currentUser
  if (user && !config.headers.Authorization) {
    const token = await user.getIdToken()
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

// Global response error handling with automatic token refresh retry on 401
api.interceptors.response.use(
  res => {
    if (res.config?._tracked) useLoadingStore.getState().stop()
    return res
  },
  async err => {
    const config = err.config
    if (config?._tracked) useLoadingStore.getState().stop()

    // If a token expired or raced, force-refresh Firebase ID token and retry ONCE before giving up
    if (err.response?.status === 401 && config && !config._retried && auth.currentUser) {
      config._retried = true
      try {
        const freshToken = await auth.currentUser.getIdToken(true)
        config.headers = { ...config.headers, Authorization: `Bearer ${freshToken}` }
        return api(config)
      } catch {
        // Fall through to reject
      }
    }

    // Only redirect to login if the user truly has NO active Firebase session and it's not a silent background call
    if (err.response?.status === 401 && !config?.silent && !auth.currentUser) {
      const path = window.location.pathname
      const onAuthPage = path === '/login' || path === '/signup'
      if (!onAuthPage) {
        const redirect = encodeURIComponent(path + window.location.search)
        window.location.replace(`/login?redirect=${redirect}`)
      }
    }
    return Promise.reject(err)
  }
)

export default api
