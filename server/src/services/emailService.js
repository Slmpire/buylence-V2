const nodemailer = require('nodemailer')
const axios = require('axios')

let transporter = null

const env = (key) => String(process.env[key] || '').trim()

function getEmailProviderStatus() {
  if (env('RESEND_API_KEY')) return { configured: true, provider: 'resend' }
  if (env('SMTP_HOST') && env('SMTP_USER') && env('SMTP_PASS')) return { configured: true, provider: 'smtp' }
  if (env('GMAIL_USER') && env('GMAIL_APP_PASSWORD')) return { configured: true, provider: 'gmail' }
  return { configured: false, provider: 'console-mock' }
}

function getTransporter() {
  if (transporter) return transporter

  const host = env('SMTP_HOST')
  const port = env('SMTP_PORT') || 587
  const user = env('SMTP_USER')
  const pass = env('SMTP_PASS')

  // Supports any free SMTP provider (Gmail App Password, Brevo free tier, Resend SMTP, Mailtrap)
  if (host && user && pass) {
    transporter = nodemailer.createTransport({
      host,
      port: Number(port),
      secure: Number(port) === 465,
      auth: { user, pass },
    })
  } else if (env('GMAIL_USER') && env('GMAIL_APP_PASSWORD')) {
    transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: env('GMAIL_USER'),
        pass: env('GMAIL_APP_PASSWORD'),
      },
    })
  }
  return transporter
}

function appUrl(path = '') {
  const base = (env('FRONTEND_URL') || env('CLIENT_URL') || 'http://localhost:5173').replace(/\/$/, '')
  if (!path) return base
  if (/^https?:\/\//i.test(path)) return path
  return `${base}${path.startsWith('/') ? '' : '/'}${path}`
}

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function wrapEmailLayout(heading, bodyHtml, ctaText, ctaLink, footerNote) {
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
          ${footerNote || 'Buylence · In-app &amp; email alerts only (no SMS charges). Need help? Visit your Orders page.'}
        </div>
      </div>
    </div>
  `
}

async function sendEmail({ to, subject, html, text }) {
  try {
    const resendKey = env('RESEND_API_KEY')
    const gmailUser = env('GMAIL_USER')
    const from =
      env('EMAIL_FROM') ||
      env('SMTP_FROM') ||
      (gmailUser ? `Buylence <${gmailUser}>` : 'Buylence <onboarding@resend.dev>')

    // 1. Primary: Resend HTTPS API (free tier: 3,000 emails/mo)
    if (resendKey) {
      const res = await axios.post(
        'https://api.resend.com/emails',
        { from, to: Array.isArray(to) ? to : [to], subject, html, text },
        {
          headers: {
            Authorization: `Bearer ${resendKey}`,
            'Content-Type': 'application/json',
          },
          timeout: 15000,
        }
      )
      console.log(`✉️ Resend email sent to ${to}: ${subject} (ID: ${res.data?.id})`)
      return { success: true, provider: 'resend', messageId: res.data?.id }
    }

    // 2. Secondary: Gmail App Password or Custom SMTP via Nodemailer
    const t = getTransporter()
    if (t) {
      const info = await t.sendMail({ from, to, subject, html, text })
      console.log(`✉️ SMTP email sent to ${to}: ${subject} (ID: ${info.messageId})`)
      return { success: true, provider: 'smtp', messageId: info.messageId }
    }

    // 3. Clean dev fallback when no email credentials are configured yet
    console.log(`[EMAIL LOG] To: ${to} | Subject: ${subject}`)
    console.log(`[EMAIL TEXT] ${text || html?.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()}`)
    return { success: true, mocked: true }
  } catch (err) {
    console.error('❌ Failed to send email:', err.response?.data || err.message)
    return { success: false, error: err.response?.data?.message || err.message }
  }
}

async function sendWelcomeEmail(to, fullName) {
  const first = esc((fullName || 'there').split(' ')[0])
  const html = wrapEmailLayout(
    `Welcome to Buylence, ${first}!`,
    `
      <p>Your Buylence account is active. Shop fresh produce, groceries, snacks and campus essentials from verified OAU vendors.</p>
      <p>Choose <strong>Instant Delivery</strong> straight to your hall gate, or save with <strong>Bulk Delivery</strong> to central campus hubs &amp; Mayfair.</p>
    `,
    'Start Shopping',
    '/marketplace'
  )
  return sendEmail({
    to,
    subject: 'Welcome to Buylence — OAU Campus Marketplace',
    html,
    text: `Welcome to Buylence, ${(fullName || 'there').split(' ')[0]}! Start shopping at ${appUrl('/marketplace')}`,
  })
}

async function sendLoginAlertEmail(to, { fullName, method = 'Email / Google', time = new Date(), device = 'Web Browser' } = {}) {
  const first = esc((fullName || 'there').split(' ')[0])
  const when = new Date(time).toLocaleString('en-NG', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Africa/Lagos',
  })
  const html = wrapEmailLayout(
    `New Sign-In to Your Account`,
    `
      <p>Hi ${first}, a new sign-in to your Buylence account was just recorded.</p>
      <div style="background-color: #F7F4EF; border: 1px solid #E4DDD3; border-radius: 10px; padding: 14px 16px; margin: 14px 0; font-size: 13px;">
        <p style="margin: 0 0 6px;"><strong>Method:</strong> ${esc(method)}</p>
        <p style="margin: 0 0 6px;"><strong>Time (WAT):</strong> ${esc(when)}</p>
        <p style="margin: 0;"><strong>Device:</strong> ${esc(device)}</p>
      </div>
      <p style="font-size: 12.5px; color: #5A5550;">
        If this was you, you don't need to do anything. If you don't recognize this activity, please change your password right away in Account Settings.
      </p>
    `,
    'Review Account Settings',
    '/user-settings'
  )
  return sendEmail({
    to,
    subject: 'New Sign-In Alert — Buylence',
    html,
    text: `Hi ${(fullName || 'there').split(' ')[0]}, a new sign-in to your Buylence account occurred on ${when} (${method}). If this wasn't you, update your password at ${appUrl('/user-settings')}.`,
  })
}

async function sendOrderPurchasedEmail(to, { fullName, orders = [], grandTotal = 0, paymentMethod = 'PAYSTACK' } = {}) {
  const first = esc((fullName || 'there').split(' ')[0])
  const firstOrder = orders[0] || {}
  const many = orders.length > 1
  const isBulk = firstOrder.deliveryType === 'BULK'
  const methodText =
    paymentMethod === 'BANK_TRANSFER' ? 'Direct Bank Transfer (Escrow)' :
    paymentMethod === 'OPAY' ? 'OPay (Escrow)' :
    'Paystack (Escrow)'

  const orderBlocks = orders.map(order => {
    const itemsHtml = (order.items || []).map(item => `
      <tr>
        <td style="padding: 6px 0; border-bottom: 1px solid #EFEAE2; font-size: 13px;">
          <strong>${esc(item.name)}</strong>
          <div style="font-size: 11px; color: #7F766B;">₦${Number(item.price).toLocaleString()} / ${esc((item.unitLabel || 'piece').toLowerCase())} × ${item.quantity}</div>
        </td>
        <td style="padding: 6px 0; border-bottom: 1px solid #EFEAE2; text-align: right; font-weight: 700; font-size: 13px;">
          ₦${(Number(item.price) * Number(item.quantity)).toLocaleString()}
        </td>
      </tr>
    `).join('')

    return `
      <div style="border: 1px solid #E4DDD3; border-radius: 10px; padding: 14px 16px; margin-bottom: 12px;">
        <div style="display: flex; justify-content: space-between; margin-bottom: 8px;">
          <strong style="color: #BE6B1A;">${esc(order.orderNumber)}</strong>
          <span style="font-size: 12px; color: #5A5550;">${esc(order.vendor?.storeName || 'Campus Store')}</span>
        </div>
        <table style="width: 100%; border-collapse: collapse;">${itemsHtml}</table>
        <div style="margin-top: 8px; font-size: 12px; color: #5A5550;">
          Delivery: ₦${Number(order.deliveryFee || 0).toLocaleString()} · Service Fee: ₦${Number(order.serviceFee || 0).toLocaleString()} ·
          <strong style="color: #1D1D1D;">Total: ₦${Number(order.total || 0).toLocaleString()}</strong>
        </div>
      </div>
    `
  }).join('')

  const deliveryHtml = isBulk
    ? `<p style="margin: 0;"><strong>Bulk Pickup Hub:</strong> ${esc(firstOrder.pickupPointName || firstOrder.deliveryHall)}${firstOrder.pickupSlotLabel ? `<br/><strong>Pickup Batch:</strong> ${esc(firstOrder.pickupSlotLabel)}` : ''}</p>`
    : `<p style="margin: 0;"><strong>Instant Delivery To:</strong> ${esc(firstOrder.deliveryHall)}${firstOrder.deliveryRoom ? ` · ${esc(firstOrder.deliveryRoom)}` : ''}</p>`

  const heading = many
    ? `Order Purchased — ${orders.length} Orders Confirmed!`
    : `Order Purchased — ${esc(firstOrder.orderNumber || 'Confirmed')}`

  const body = `
    <p>Hi ${first}, thank you for your purchase! Your payment of <strong>₦${Number(grandTotal).toLocaleString()}</strong> via <strong>${esc(methodText)}</strong> is now held safely in <strong>Buylence Escrow</strong>.</p>
    <div style="background-color: #F0FDF4; border: 1px solid #BBF7D0; border-radius: 10px; padding: 12px 14px; margin: 14px 0; font-size: 13px; color: #166534;">
      ${deliveryHtml}
    </div>
    ${orderBlocks}
    <p style="font-size: 12.5px; color: #5A5550;">
      Your vendor has been notified to start preparing your order. You'll receive live updates &amp; your 6-digit verification code in-app and via email.
    </p>
  `

  const ctaLink = many ? '/orders' : `/orders/${firstOrder.id || ''}`
  return sendEmail({
    to,
    subject: `${heading} — Buylence`,
    html: wrapEmailLayout(heading, body, 'Track My Order', ctaLink),
    text: `Hi ${(fullName || 'there').split(' ')[0]}, your payment of ₦${Number(grandTotal).toLocaleString()} is confirmed and held in Escrow. Track your order at ${appUrl(ctaLink)}.`,
  })
}

async function sendVendorNewOrderEmail(to, { vendorName, order }) {
  const isBulk = order.deliveryType === 'BULK'
  const itemsList = (order.items || [])
    .map(i => `<li><strong>${esc(i.name)}</strong> — ${i.quantity} × ${esc(i.unitLabel || 'unit')} (₦${(Number(i.price) * Number(i.quantity)).toLocaleString()})</li>`)
    .join('')

  const body = `
    <p>Hi ${esc(vendorName || 'Vendor')}, you have a new paid order ready for confirmation!</p>
    <div style="background-color: #FFF8F2; border: 1px solid #F0D9C0; border-radius: 10px; padding: 14px 16px; margin: 14px 0;">
      <p style="margin: 0 0 6px;"><strong>Order ID:</strong> ${esc(order.orderNumber)}</p>
      <p style="margin: 0 0 6px;"><strong>Amount (Escrow Funded):</strong> ₦${Number(order.total || 0).toLocaleString()}</p>
      <p style="margin: 0 0 6px;"><strong>Delivery Type:</strong> ${isBulk ? `Bulk Pickup (${esc(order.pickupPointName || order.deliveryHall)}${order.pickupSlotLabel ? ` · ${esc(order.pickupSlotLabel)}` : ''})` : `Instant Delivery to ${esc(order.deliveryHall)}`}</p>
      <p style="margin: 0;"><strong>Buyer:</strong> ${esc(order.recipientName || order.buyer?.fullName || 'Customer')}</p>
    </div>
    ${itemsList ? `<p style="margin: 10px 0 4px;"><strong>Items:</strong></p><ul style="margin: 0 0 12px; padding-left: 18px;">${itemsList}</ul>` : ''}
    <p style="font-size: 13px; color: #5A5550;">Open your Vendor Delivery page to confirm &amp; mark the order ready for pickup.</p>
  `
  return sendEmail({
    to,
    subject: `New Paid Order (${order.orderNumber}) — Buylence`,
    html: wrapEmailLayout(`New Order: ${esc(order.orderNumber)}`, body, 'Manage Order Now', '/vendor/delivery'),
    text: `New paid order ${order.orderNumber} (₦${Number(order.total || 0).toLocaleString()}). Manage it at ${appUrl('/vendor/delivery')}.`,
  })
}

async function sendVendorWelcomeEmail(to, { fullName, storeName, hall }) {
  const first = esc((fullName || 'Vendor').split(' ')[0])
  const body = `
    <p>Congratulations ${first}! Your campus store <strong>${esc(storeName)}</strong> (${esc(hall)}) is now live on Buylence.</p>
    <p>Next steps to start receiving orders today:</p>
    <ol style="padding-left: 18px;">
      <li>Add your products with clear photos, unit options (e.g. Sachet, Pack, Paint Bucket, Carton) and live stock counts.</li>
      <li>Turn on Special Deals on fast-moving items to appear on the Flash Deals shelf.</li>
      <li>Watch your in-app notifications &amp; email for new paid orders.</li>
    </ol>
  `
  return sendEmail({
    to,
    subject: `Your Store "${storeName}" is Live on Buylence!`,
    html: wrapEmailLayout('Your Store is Live!', body, 'Go to Vendor Dashboard', '/vendor/dashboard'),
    text: `Congratulations! Your store "${storeName}" is live on Buylence. Open your Vendor Dashboard at ${appUrl('/vendor/dashboard')}.`,
  })
}

async function sendEscrowReleasedEmail(to, { recipientName, order, role = 'vendor' }) {
  const name = esc(recipientName || 'Partner')
  const body = role === 'vendor'
    ? `
      <p>Hi ${name}, the buyer has confirmed receipt of order <strong>${esc(order.orderNumber)}</strong>.</p>
      <div style="background-color: #F0FDF4; border: 1px solid #BBF7D0; border-radius: 10px; padding: 14px 16px; margin: 14px 0; color: #166534;">
        <strong>₦${Number(order.subtotal || order.total || 0).toLocaleString()}</strong> has been released from escrow to your earnings balance.
      </div>
    `
    : `
      <p>Hi ${name}, your order <strong>${esc(order.orderNumber)}</strong> is complete and escrow payment has been released. Thank you for shopping on Buylence!</p>
    `
  return sendEmail({
    to,
    subject: role === 'vendor'
      ? `Escrow Released for ${order.orderNumber} — Buylence`
      : `Order Completed (${order.orderNumber}) — Buylence`,
    html: wrapEmailLayout(
      role === 'vendor' ? 'Payment Released from Escrow!' : 'Order Completed!',
      body,
      role === 'vendor' ? 'View Vendor Earnings' : 'View Order',
      role === 'vendor' ? '/vendor/earnings' : `/orders/${order.id}`
    ),
    text: role === 'vendor'
      ? `Escrow released for order ${order.orderNumber}. View earnings at ${appUrl('/vendor/earnings')}.`
      : `Order ${order.orderNumber} completed! Thank you for shopping on Buylence.`,
  })
}

async function sendOrderStatusEmail(to, title, statusMessage, detailsLink) {
  const subject = `${title} — Buylence`
  const html = wrapEmailLayout(
    esc(title),
    `
      <div style="background-color: #F7F4EF; border: 1px solid #E4DDD3; padding: 14px 16px; border-radius: 10px; margin: 12px 0; font-weight: 600; color: #1D1D1D;">
        ${esc(statusMessage)}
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
      ? `Your order is ready for collection at <strong>${esc(pickupPointName || 'your selected pickup point')}</strong>${pickupSlotLabel ? ` (${esc(pickupSlotLabel)})` : ''}.`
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
    html: wrapEmailLayout(esc(heading), body, 'Open Order', `/orders/${orderId}`),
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

async function sendNewsletterWelcomeEmail(to) {
  const html = wrapEmailLayout(
    'You’re on the Flash Deals List!',
    `
      <p>Thanks for subscribing to the <strong>Buylence Flash Deals Newsletter</strong>.</p>
      <p>Every week you'll be first to hear about massive campus discounts, Saturday morning food &amp; grocery drops, and Bulk Pickup offers across OAU Campus &amp; Mayfair.</p>
    `,
    'Browse Live Special Deals',
    '/special-deals',
    'You subscribed via Buylence. No spam, just genuine campus deals.'
  )
  return sendEmail({
    to,
    subject: 'Welcome to Buylence Flash Deals!',
    html,
    text: `You're subscribed to Buylence Flash Deals! Browse current deals at ${appUrl('/special-deals')}.`,
  })
}

async function sendNewsletterBroadcastEmail(to, { subject, headline, body, ctaText = 'Shop Flash Deals', ctaLink = '/special-deals' }) {
  const safeBody = esc(body).replace(/\n/g, '<br/>')
  const html = wrapEmailLayout(
    esc(headline || subject),
    `<p style="line-height: 1.7;">${safeBody}</p>`,
    ctaText,
    ctaLink,
    'You received this email because you subscribed to Buylence Flash Deals.'
  )
  return sendEmail({
    to,
    subject: `${subject} — Buylence`,
    html,
    text: `${headline || subject}\n\n${body}\n\n${appUrl(ctaLink)}`,
  })
}

module.exports = {
  getEmailProviderStatus,
  sendEmail,
  sendWelcomeEmail,
  sendLoginAlertEmail,
  sendOrderPurchasedEmail,
  sendVendorNewOrderEmail,
  sendVendorWelcomeEmail,
  sendEscrowReleasedEmail,
  sendOrderStatusEmail,
  sendVerificationCodeEmail,
  sendPreferencesUpdatedEmail,
  sendNewsletterWelcomeEmail,
  sendNewsletterBroadcastEmail,
}
