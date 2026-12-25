import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  updateProfile as firebaseUpdateProfile,
  sendPasswordResetEmail,
  signInWithPopup,
} from 'firebase/auth'
import { auth, googleProvider } from '../lib/firebase'
import api from '../lib/axios'

const useAuthStore = create(
  persist(
    (set, get) => ({
      user: null,
      isLoggedIn: false,
      loading: true,

      // Listens to Firebase auth state and syncs with backend
      initAuth: () => {
        const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
          if (firebaseUser) {
            // If we already have a cached user for this session, stop blocking UI immediately
            if (get().user) {
              set({ isLoggedIn: true, loading: false })
            }
            try {
              const res = await api.get('/auth/me', { silent: true })
              set({
                user: res.data.user,
                isLoggedIn: true,
                loading: false,
              })
            } catch (err) {
              console.error('Failed to sync user:', err)
              // Only sign out if the backend explicitly rejected credentials (401/403).
              // Keep persisted user logged in on temporary network/cold-start errors.
              const status = err.response?.status
              if (status === 401 || status === 403) {
                set({ user: null, isLoggedIn: false, loading: false })
              } else {
                set(state => ({
                  isLoggedIn: Boolean(state.user),
                  loading: false,
                }))
              }
            }
          } else {
            set({ user: null, isLoggedIn: false, loading: false })
          }
        })
        return unsubscribe
      },

      // Login / Signup with Google
      loginWithGoogle: async (desiredRole = 'BUYER') => {
        const cred = await signInWithPopup(auth, googleProvider)
        const fullName = cred.user.displayName || (cred.user.email ? cred.user.email.split('@')[0] : 'User')
        const res = await api.post('/auth/sync', {
          fullName,
          role: desiredRole,
        })

        set({ user: res.data.user, isLoggedIn: true, loading: false })
        if (!res.data.isNewUser) {
          api.post('/auth/login-alert', { method: 'Google Sign-In' }, { silent: true }).catch(() => {})
        }
        return res.data.user
      },

      // Login with Email & Password (or partial merge update)
      login: async (credentialsOrUserData) => {
        if (credentialsOrUserData.password !== undefined) {
          const email = String(credentialsOrUserData.email || '').trim().toLowerCase()
          const password = credentialsOrUserData.password
          const cred = await signInWithEmailAndPassword(auth, email, password)
          await cred.user.getIdToken(true)
          const res = await api.get('/auth/me')
          set({ user: res.data.user, isLoggedIn: true, loading: false })
          api.post('/auth/login-alert', { method: 'Email & Password' }, { silent: true }).catch(() => {})
          return res.data.user
        } else {
          set(state => ({
            user: { ...state.user, ...credentialsOrUserData },
            isLoggedIn: true,
          }))
        }
      },

      // Signup with normal Email & Password
      signup: async ({ fullName, email, phone = '', password, role = 'BUYER' }) => {
        const cleanEmail = String(email || '').trim().toLowerCase()
        const cleanName = String(fullName || '').trim()
        const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password)
        await firebaseUpdateProfile(cred.user, { displayName: cleanName })
        // Force a fresh token so the backend sees displayName immediately
        await cred.user.getIdToken(true)

        const res = await api.post('/auth/sync', {
          fullName: cleanName,
          phone: phone ? String(phone).trim() : undefined,
          role,
        })
        set({ user: res.data.user, isLoggedIn: true, loading: false })
        return res.data.user
      },

      // Password reset email via Firebase Auth
      resetPassword: async (email) => {
        const cleanEmail = String(email || '').trim().toLowerCase()
        if (!cleanEmail) throw new Error('Please enter your email address first.')
        await sendPasswordResetEmail(auth, cleanEmail)
      },

      // Logout
      logout: async () => {
        await signOut(auth)
        set({ user: null, isLoggedIn: false })
      },

      // Update profile
      updateProfile: async (data) => {
        const res = await api.patch('/auth/profile', data)
        set(state => ({
          user: { ...state.user, ...res.data.user },
        }))
        return res.data.user
      },

      // Vendor onboarding
      onboardVendor: async ({ storeName, hall, storeType, categories, description }) => {
        const res = await api.post('/vendors/onboard', {
          storeName, hall, storeType, categories, description,
        })
        const userRes = await api.get('/auth/me')
        set({ user: userRes.data.user })
        return res.data.vendor
      },
    }),
    {
      name: 'buylence-auth',
      partialize: (state) => ({
        user: state.user,
        isLoggedIn: state.isLoggedIn,
      }),
    }
  )
)

export default useAuthStore
