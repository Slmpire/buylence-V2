const admin = require('../config/firebase')
const prisma = require('../utils/prisma')

const USER_INCLUDE = {
  vendor: true,
  rider: true,
  pickupManager: {
    include: {
      pickupPoint: true,
    },
  },
}

async function authenticate(req, res, next) {
  const authHeader = req.headers.authorization || ''
  const token = authHeader.startsWith('Bearer ')
    ? authHeader.split(' ')[1]
    : null

  if (!token) {
    return res.status(401).json({
      error: 'No authentication token provided.',
    })
  }

  let decoded

  try {
    decoded = await admin.auth().verifyIdToken(token)
  } catch (err) {
    console.error('Token verification failed:', err.message)

    return res.status(401).json({
      error: 'Invalid or expired authentication token.',
    })
  }

  try {
    let user = await prisma.user.findUnique({
      where: { firebaseUid: decoded.uid },
      include: USER_INCLUDE,
    })

    // First-time sign-in or email/password signup: link existing email or auto-provision User row
    if (!user) {
      const email = (decoded.email || '').trim().toLowerCase()
      const fallbackName =
        decoded.name ||
        (email ? email.split('@')[0] : 'Buylence User')

      if (email) {
        const byEmail = await prisma.user.findUnique({
          where: { email },
          include: USER_INCLUDE,
        })
        if (byEmail) {
          user = await prisma.user.update({
            where: { id: byEmail.id },
            data: {
              firebaseUid: decoded.uid,
              ...(decoded.picture && !byEmail.avatarUrl ? { avatarUrl: decoded.picture } : {}),
            },
            include: USER_INCLUDE,
          })
        }
      }

      if (!user) {
        try {
          user = await prisma.user.create({
            data: {
              firebaseUid: decoded.uid,
              email: email || `${decoded.uid}@users.buylence.local`,
              fullName: fallbackName,
              avatarUrl: decoded.picture || null,
              role: 'BUYER',
            },
            include: USER_INCLUDE,
          })
          req.isNewUser = true
        } catch (createErr) {
          // Concurrent request (e.g. onAuthStateChanged /auth/me + /auth/sync racing on signup)
          if (createErr.code === 'P2002') {
            user = await prisma.user.findUnique({
              where: { firebaseUid: decoded.uid },
              include: USER_INCLUDE,
            })
            if (!user && email) {
              user = await prisma.user.findUnique({
                where: { email },
                include: USER_INCLUDE,
              })
            }
          } else {
            throw createErr
          }
        }
      }
    }

    if (!user) {
      return res.status(401).json({
        error: 'Unable to load your account. Please sign in again.',
      })
    }

    req.user = user
    req.firebaseUser = decoded

    next()
  } catch (err) {
    console.error('Auth DB error:', err.message)

    return res.status(500).json({
      error: 'Server error while loading your account.',
    })
  }
}

module.exports = authenticate
