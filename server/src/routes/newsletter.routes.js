const express = require('express')
const router = express.Router()
const asyncHandler = require('express-async-handler')
const prisma = require('../utils/prisma')
const authenticate = require('../middleware/auth')
const requireRole = require('../middleware/requireRole')
const { sendNewsletterWelcomeEmail, sendNewsletterBroadcastEmail } = require('../services/emailService')

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

// POST /api/newsletter/subscribe — Public
router.post('/subscribe', asyncHandler(async (req, res) => {
  const rawEmail = String(req.body?.email || '').trim().toLowerCase()
  const source = String(req.body?.source || 'footer').trim().slice(0, 40)

  if (!rawEmail || !EMAIL_RE.test(rawEmail)) {
    return res.status(400).json({ error: 'Please enter a valid email address.' })
  }

  const existing = await prisma.newsletterSubscriber.findUnique({ where: { email: rawEmail } })
  if (existing && existing.isActive) {
    return res.json({
      subscribed: true,
      alreadySubscribed: true,
      message: 'You are already subscribed to Buylence Flash Deals!',
    })
  }

  await prisma.newsletterSubscriber.upsert({
    where: { email: rawEmail },
    update: { isActive: true, unsubscribedAt: null, source },
    create: { email: rawEmail, isActive: true, source },
  })

  // Send welcome/confirmation email asynchronously
  sendNewsletterWelcomeEmail(rawEmail).catch(() => {})

  res.status(201).json({
    subscribed: true,
    alreadySubscribed: false,
    message: 'Subscribed! Check your inbox for your welcome email & upcoming flash deals.',
  })
}))

// POST /api/newsletter/unsubscribe — Public
router.post('/unsubscribe', asyncHandler(async (req, res) => {
  const rawEmail = String(req.body?.email || '').trim().toLowerCase()
  if (!rawEmail || !EMAIL_RE.test(rawEmail)) {
    return res.status(400).json({ error: 'Please provide a valid email address.' })
  }

  await prisma.newsletterSubscriber.updateMany({
    where: { email: rawEmail },
    data: { isActive: false, unsubscribedAt: new Date() },
  })

  res.json({ unsubscribed: true, message: 'You have been unsubscribed from Buylence newsletter emails.' })
}))

// GET /api/newsletter/subscribers — Admin only
router.get('/subscribers', authenticate, requireRole('ADMIN'), asyncHandler(async (req, res) => {
  const subscribers = await prisma.newsletterSubscriber.findMany({
    orderBy: { createdAt: 'desc' },
  })
  res.json({
    subscribers,
    total: subscribers.length,
    activeCount: subscribers.filter(s => s.isActive).length,
  })
}))

// POST /api/newsletter/broadcast — Admin only (send a Flash Deals email to all active subscribers)
router.post('/broadcast', authenticate, requireRole('ADMIN'), asyncHandler(async (req, res) => {
  const subject = String(req.body?.subject || '').trim()
  const headline = String(req.body?.headline || subject).trim()
  const body = String(req.body?.body || '').trim()
  const ctaText = String(req.body?.ctaText || 'Shop Flash Deals').trim()
  const ctaLink = String(req.body?.ctaLink || '/special-deals').trim()

  if (!subject || !body) {
    return res.status(400).json({ error: 'Subject and message body are required.' })
  }

  const active = await prisma.newsletterSubscriber.findMany({
    where: { isActive: true },
    select: { email: true },
  })

  if (active.length === 0) {
    return res.status(400).json({ error: 'There are no active newsletter subscribers yet.' })
  }

  let sentCount = 0
  for (const sub of active) {
    const r = await sendNewsletterBroadcastEmail(sub.email, { subject, headline, body, ctaText, ctaLink })
    if (r?.success) sentCount += 1
  }

  res.json({
    sent: sentCount,
    total: active.length,
    message: `Newsletter sent to ${sentCount} of ${active.length} active subscriber${active.length === 1 ? '' : 's'}.`,
  })
}))

module.exports = router
