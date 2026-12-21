const express = require('express')
const router = express.Router()
const asyncHandler = require('express-async-handler')
const prisma = require('../utils/prisma')
const authenticate = require('../middleware/auth')
const requireRole = require('../middleware/requireRole')
const { sendWelcomeEmail } = require('../services/emailService')

const USER_INCLUDE = {
  vendor: true,
  rider: true,
  pickupManager: {
    include: {
      pickupPoint: true,
    },
  },
}

// POST /api/auth/sync
// Called by the frontend after Firebase sign-in or email/password signup.
// Updates the user record in our DB and returns the full profile.
router.post('/sync', authenticate, asyncHandler(async (req, res) => {
  const { fullName, phone, hall, room, matric, role } = req.body

  const dataToUpdate = {}
  if (fullName && String(fullName).trim()) dataToUpdate.fullName = String(fullName).trim()
  if (phone && String(phone).trim()) dataToUpdate.phone = String(phone).trim()
  if (hall && String(hall).trim()) dataToUpdate.hall = String(hall).trim()
  if (room && String(room).trim()) dataToUpdate.room = String(room).trim()
  if (matric && String(matric).trim()) dataToUpdate.matric = String(matric).trim()
  if (role && ['BUYER', 'VENDOR'].includes(role)) {
    // Only allow setting BUYER or VENDOR for non-privileged accounts
    if (req.user.role === 'BUYER' || role === req.user.role) {
      dataToUpdate.role = role
    }
  }

  const user = Object.keys(dataToUpdate).length > 0
    ? await prisma.user.update({
        where: { id: req.user.id },
        data: dataToUpdate,
        include: USER_INCLUDE,
      })
    : req.user

  if (req.isNewUser && user.email) {
    sendWelcomeEmail(user.email, user.fullName).catch(() => {})
  }

  res.json({ user })
}))

// GET /api/auth/me
// Returns the currently authenticated user's full profile.
router.get('/me', authenticate, asyncHandler(async (req, res) => {
  res.json({ user: req.user })
}))

// GET /api/auth/users — admin only
router.get('/users', authenticate, requireRole('ADMIN'), asyncHandler(async (req, res) => {
  const users = await prisma.user.findMany({
    orderBy: { createdAt: 'desc' },
    select: {
      id: true, fullName: true, email: true, phone: true,
      role: true, hall: true, createdAt: true,
      pickupManager: {
        select: { id: true, isActive: true, pickupPoint: { select: { id: true, name: true } } },
      },
    },
  })
  res.json({ users })
}))

// PATCH /api/auth/profile
// Updates buyer profile fields.
router.patch('/profile', authenticate, asyncHandler(async (req, res) => {
  const { fullName, phone, hall, room, matric, bio } = req.body
  const user = await prisma.user.update({
    where: { id: req.user.id },
    data: {
      ...(fullName && { fullName }),
      ...(phone !== undefined && { phone }),
      ...(hall !== undefined && { hall }),
      ...(room !== undefined && { room }),
      ...(matric !== undefined && { matric }),
      ...(bio !== undefined && { bio }),
    },
    include: USER_INCLUDE,
  })
  res.json({ user })
}))

module.exports = router
