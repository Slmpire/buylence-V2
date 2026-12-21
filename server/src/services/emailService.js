const nodemailer = require('nodemailer')
const axios = require('axios')

let transporter = null

function getTransporter() {
  if (transporter) return transporter

  const host = process.env.SMTP_HOST
  const port = process.env.SMTP_PORT || 587
  const user = process.env.SMTP_USER
  const pass = process.env.SMTP_PASS

  // Supports any free SMTP provider (Gmail App Password, Brevo free tier, Resend SMTP, Mailtrap)
  if (host && user && pass) {
    transporter = nodemailer.createTransport({
      host,
      port: Number(port),
      secure: Number(port) === 465,
      auth: { user, pass },
    })
  } else if (process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD) {
    transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: process.env.GMAIL_USER,
        pass: process.env.GMAIL_APP_PASSWORD,
      },
    })
  }
  return transporter
}

function appUrl(path = '') {
  const base = (process.env.FRONTEND_URL || process.env.CLIENT_URL || 'http://localhost:5173').replace(/\/$/, '')
  if (!path) return base
  if (/^https?:\/\//i.test(path)) return path
  return `${base}${path.startsWith('/') ? '' : '/'}${path}`
}

function wrapEmailLayout(heading, bodyHtml, ctaText, ctaLink) {
  return `
    <div style="font-family: Inter, Arial, sans-serif; background-color: #F7F4EF; padding: 28px 16px;">
      <div style="max-width: 580px; margin: 0 auto; background-color: #FFFFFF; border: 1px solid #E4DDD3; border-radius: 14px; overflow: hidden;">
        <div style="background-color: #1A1A1A; padding: 18px 24px;">
          <span style="color: #FFFFFF; font-size: 16px; font-weight: 900; letter-spacing: 0.04em;">BUYLENCE</span>
          <span style="color: #BE864B; font-size: 11px; font-weight: 700; margin-left: 8px;">OAU CAMPUS MARKETPLACE</span>
        </div>
        <div style="padding: 24px; color: #1D1D1D; line-height: 1.6; font-size: 14px;">
          <h2 style="color: #1D1D1D; margin: 0 0 12px; font-size: 20px; font-weight: 900;">${heading}</h2>
          ${bodyHtml}
          ${ctaText && ctaLink ? `
            <div style="margin-top: 22px;">
              <a href="${appUrl(ctaLink)}" style="display: inline-block; background-color: #BE6B1A; color: #FFFFFF; padding: 12px 22px; text-decoration: none; border-radius: 8px; font-weight: 700; font-size: 13px;">
                ${ctaText}
              </a>
            </div>
          ` : ''}
        </div>
        <div style="background-color: #FAF8F5; padding: 14px 24px; border-top: 1px solid #EFEAE2; font-size: 11px; color: #8C857B;">
          Buylence · In-app & email alerts only (no SMS charges). If you need help, visit your Orders page.
        </div>
      </div>
    </div>
  `
}

async function sendEmail({ to, subject, html, text }) {
  try {
    const from =
      process.env.EMAIL_FROM ||
      process.env.SMTP_FROM ||
      process.env.GMAIL_USER ||
      'Buylence <onboarding@resend.dev>'

    // 1. Primary: Resend HTTPS API (free tier: 3,000 emails/mo, never blocked by cloud SMTP firewalls)
    if (process.env.RESEND_API_KEY) {
      const res = await axios.post(
        'https://api.resend.com/emails',
        { from, to: Array.isArray(to) ? to : [to], subject, html, text },
        {
          headers: {
            Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
            'Content-Type': 'application/json',
          },
          timeout: 15000,
        }
      )
      console.log(`✉️ Resend email sent to ${to}: ${subject} (ID: ${res.data?.id})`)
      return { success: true, provider: 'resend', messageId: res.data?.id }
    }

    // 2. Secondary: SMTP / Gmail via Nodemailer
    const t = getTransporter()
    if (t) {
      const info = await t.sendMail({ from, to, subject, html, text })
      console.log(`✉️ SMTP email sent to ${to}: ${subject} (ID: ${info.messageId})`)
      return { success: true, provider: 'smtp', messageId: info.messageId }
    }

    // 3. Clean dev fallback when no email credentials are set yet
    console.log(`[EMAIL LOG] To: ${to} | Subject: ${subject}`)
    console.log(`[EMAIL TEXT] ${text || html?.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()}`)
    return { success: true, mocked: true }
  } catch (err) {
    console.error('❌ Failed to send email:', err.response?.data || err.message)
    return { success: false, error: err.response?.data?.message || err.message }
  }
}

async function sendWelcomeEmail(to, fullName) {
  const first = (fullName || 'there').split(' ')[0]
  const html = wrapEmailLayout(
    `Welcome to Buylence, ${first}!`,
    `
      <p>Your account is ready. Browse fresh produce, groceries, snacks and campus essentials from verified OAU vendors.</p>
      <p>Choose <strong>Instant Delivery</strong> straight to your hall gate, or save money with <strong>Bulk Delivery</strong> to central campus hubs &amp; Mayfair.</p>
    `,
    'Start Shopping',
    '/marketplace'
  )
  return sendEmail({
    to,
    subject: 'Welcome to Buylence — OAU Campus Marketplace',
    html,
    text: `Welcome to Buylence, ${first}! Start shopping at ${appUrl('/marketplace')}`,
  })
}

async function sendOrderStatusEmail(to, title, statusMessage, detailsLink) {
  const subject = `${title} — Buylence`
  const html = wrapEmailLayout(
    title,
    `
      <div style="background-color: #F7F4EF; border: 1px solid #E4DDD3; padding: 14px 16px; border-radius: 10px; margin: 12px 0; font-weight: 600; color: #1D1D1D;">
        ${statusMessage}
      </div>
      <p style="font-size: 13px; color: #5A5550; margin: 10px 0 0;">
        Open your order page to track live status or view your verification code.
      </p>
    `,
    'View Order Details',
    detailsLink || '/orders'
  )
  return sendEmail({ to, subject, html, text: `${title}: ${statusMessage} (${appUrl(detailsLink || '/orders')})` })
}

async function sendVerificationCodeEmail(to, { orderNumber, code, deliveryType, pickupPointName, pickupSlotLabel, orderId }) {
  const isBulk = deliveryType === 'BULK'
  const heading = isBulk
    ? `Your Bulk Pickup Code (${orderNumber})`
    : `Your Instant Delivery Code (${orderNumber})`
  const formatted = String(code).replace(/(\d{3})(\d{3})/, '$1 $2')

  const body = `
    <p>${isBulk
      ? `Your order is ready for collection at <strong>${pickupPointName || 'your selected pickup point'}</strong>${pickupSlotLabel ? ` (${pickupSlotLabel})` : ''}.`
      : `Your order is on the way. Give this code to your rider only after inspecting your items.`
    }</p>
    <div style="background-color: #FFF8F2; border: 2px dashed #BE864B; border-radius: 12px; padding: 18px; text-align: center; margin: 16px 0;">
      <p style="margin: 0 0 6px; font-size: 11px; font-weight: 800; letter-spacing: 0.1em; color: #BE864B;">6-DIGIT VERIFICATION CODE</p>
      <p style="margin: 0; font-size: 32px; font-weight: 900; letter-spacing: 0.2em; color: #1D1D1D; font-family: monospace;">${formatted}</p>
    </div>
    <p style="font-size: 12px; color: #7F766B;">
      ${isBulk
        ? 'Show this code to the Pickup Manager at the hub to collect your items.'
        : 'Only share this code with the rider once you have received your items.'}
    </p>
  `
  return sendEmail({
    to,
    subject: `${heading} — Buylence`,
    html: wrapEmailLayout(heading, body, 'Open Order', `/orders/${orderId}`),
    text: `${heading}: Code ${formatted}. Open order: ${appUrl(`/orders/${orderId}`)}`,
  })
}

async function sendPreferencesUpdatedEmail(to, preferences) {
  const html = wrapEmailLayout(
    'Notification Settings Saved',
    `
      <p>Your in-app &amp; email notification preferences have been updated:</p>
      <ul>
        <li><strong>Order Updates:</strong> ${preferences.orderUpdates ? 'Enabled' : 'Disabled'}</li>
        <li><strong>Flash Deals:</strong> ${preferences.flashDeals ? 'Enabled' : 'Disabled'}</li>
        <li><strong>Vendor Messages:</strong> ${preferences.vendorMessages ? 'Enabled' : 'Disabled'}</li>
        <li><strong>Weekly Digest:</strong> ${preferences.weeklyDigest ? 'Enabled' : 'Disabled'}</li>
        <li><strong>Marketing Emails:</strong> ${preferences.marketingEmails ? 'Enabled' : 'Disabled'}</li>
      </ul>
    `,
    'Manage Settings',
    '/user-settings'
  )
  return sendEmail({
    to,
    subject: 'Notification Preferences Updated — Buylence',
    html,
    text: 'Your notification preferences on Buylence have been updated.',
  })
}

module.exports = {
  sendEmail,
  sendWelcomeEmail,
  sendOrderStatusEmail,
  sendVerificationCodeEmail,
  sendPreferencesUpdatedEmail,
}
