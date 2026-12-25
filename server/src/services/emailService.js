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

/**
 * Modern, high-craft responsive HTML email wrapper for Buylence.
 */
function wrapEmailLayout({
  badge = 'BUYLENCE UPDATE',
  badgeBg = '#FFF3E4',
  badgeColor = '#9A5412',
  heading,
  subtitle = '',
  bodyHtml,
  ctaText,
  ctaLink,
  footerNote,
}) {
  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
</head>
<body style="margin:0; padding:0; background-color:#F4F0E9; font-family: -apple-system, BlinkMacSystemFont, 'Inter', 'Segoe UI', Roboto, Arial, sans-serif; color:#1A1A1A;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F4F0E9; padding:28px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:580px; background-color:#FFFFFF; border-radius:18px; overflow:hidden; border:1px solid #E8E1D6; box-shadow:0 8px 30px rgba(26,26,26,0.06);">
          <!-- Gold top accent -->
          <tr>
            <td style="height:4px; background:linear-gradient(90deg, #9A662F 0%, #D99B52 50%, #BE6B1A 100%);"></td>
          </tr>
          <!-- Brand Header -->
          <tr>
            <td style="background-color:#161614; padding:22px 28px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td>
                    <span style="display:inline-block; color:#FFFFFF; font-size:18px; font-weight:900; letter-spacing:0.06em;">BUYLENCE</span>
                    <span style="display:inline-block; margin-left:10px; background-color:rgba(217,155,82,0.16); color:#F2C58E; font-size:10px; font-weight:800; letter-spacing:0.1em; padding:4px 9px; border-radius:999px;">OAU CAMPUS</span>
                  </td>
                  <td align="right" style="font-size:11px; color:#9C9488; font-weight:600;">
                    Escrow Protected
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Main Body -->
          <tr>
            <td style="padding:28px 28px 26px;">
              <span style="display:inline-block; background-color:${badgeBg}; color:${badgeColor}; font-size:10px; font-weight:800; letter-spacing:0.1em; padding:5px 11px; border-radius:999px; margin-bottom:14px;">
                ${badge}
              </span>
              <h1 style="margin:0 0 8px; font-size:22px; line-height:1.25; font-weight:900; color:#161614; letter-spacing:-0.4px;">
                ${heading}
              </h1>
              ${subtitle ? `<p style="margin:0 0 18px; font-size:14px; color:#6E665C; line-height:1.6;">${subtitle}</p>` : ''}

              <div style="font-size:14px; line-height:1.65; color:#2C2A27;">
                ${bodyHtml}
              </div>

              ${ctaText && ctaLink ? `
                <div style="margin-top:24px;">
                  <a href="${appUrl(ctaLink)}" style="display:inline-block; background:linear-gradient(90deg, #9A662F 0%, #BE6B1A 100%); color:#FFFFFF; text-decoration:none; font-size:13.5px; font-weight:800; letter-spacing:0.03em; padding:13px 26px; border-radius:999px;">
                    ${ctaText} &rarr;
                  </a>
                </div>
              ` : ''}
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color:#FAF7F2; padding:18px 28px; border-top:1px solid #EFE9DF;">
              <p style="margin:0 0 4px; font-size:11.5px; color:#7F766B; line-height:1.5;">
                ${footerNote || 'Buylence Campus Marketplace &middot; Instant Delivery &amp; Scheduled Bulk Pickup across OAU &amp; Mayfair.'}
              </p>
              <p style="margin:0; font-size:11px; color:#A39B90;">
                In-app &amp; email alerts only &middot; <a href="${appUrl('/orders')}" style="color:#BE6B1A; text-decoration:none; font-weight:600;">My Orders</a> &middot; <a href="${appUrl('/user-settings')}" style="color:#BE6B1A; text-decoration:none; font-weight:600;">Notification Settings</a>
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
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

    const t = getTransporter()
    if (t) {
      const info = await t.sendMail({ from, to, subject, html, text })
      console.log(`✉️ SMTP email sent to ${to}: ${subject} (ID: ${info.messageId})`)
      return { success: true, provider: 'smtp', messageId: info.messageId }
    }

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
  const html = wrapEmailLayout({
    badge: 'WELCOME TO BUYLENCE',
    badgeBg: '#F0FDF4',
    badgeColor: '#166534',
    heading: `Glad you're here, ${first}!`,
    subtitle: 'Your OAU campus marketplace account is live and ready.',
    bodyHtml: `
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:12px 0 18px; border-collapse:separate; border-spacing:0 8px;">
        <tr>
          <td style="background:#FAF7F2; border:1px solid #EAE2D6; border-radius:12px; padding:12px 14px;">
            <strong style="color:#161614;">&#9889; Instant Delivery</strong>
            <div style="font-size:12.5px; color:#6E665C; margin-top:2px;">Direct rider dispatch to your hall gate or off-campus address.</div>
          </td>
        </tr>
        <tr>
          <td style="background:#F0FDF4; border:1px solid #BBF7D0; border-radius:12px; padding:12px 14px;">
            <strong style="color:#166534;">&#128230; Bulk Pickup Hubs (Save up to 60%)</strong>
            <div style="font-size:12.5px; color:#166534; margin-top:2px;">Fixed 8am, 12pm, 3pm &amp; 6pm drops across campus &amp; Mayfair with 6-digit Pickup Manager verification.</div>
          </td>
        </tr>
        <tr>
          <td style="background:#FFF8F2; border:1px solid #F0D9C0; border-radius:12px; padding:12px 14px;">
            <strong style="color:#9A5412;">&#128274; 100% Escrow Protected</strong>
            <div style="font-size:12.5px; color:#7A4F28; margin-top:2px;">Your payment stays safely locked until your order is verified and you confirm receipt.</div>
          </td>
        </tr>
      </table>
    `,
    ctaText: 'Start Shopping',
    ctaLink: '/marketplace',
  })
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
  const html = wrapEmailLayout({
    badge: 'SECURITY ALERT',
    badgeBg: '#EFF6FF',
    badgeColor: '#1D4ED8',
    heading: 'New Sign-In to Your Account',
    subtitle: `Hi ${first}, we noticed a fresh sign-in on your Buylence account.`,
    bodyHtml: `
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#FAF7F2; border:1px solid #E8E1D6; border-radius:12px; padding:14px 16px; margin:8px 0 16px;">
        <tr>
          <td style="padding:4px 0; font-size:12.5px; color:#7F766B; width:110px;">Method</td>
          <td style="padding:4px 0; font-size:13px; font-weight:700; color:#161614;">${esc(method)}</td>
        </tr>
        <tr>
          <td style="padding:4px 0; font-size:12.5px; color:#7F766B;">Time (WAT)</td>
          <td style="padding:4px 0; font-size:13px; font-weight:700; color:#161614;">${esc(when)}</td>
        </tr>
        <tr>
          <td style="padding:4px 0; font-size:12.5px; color:#7F766B;">Device</td>
          <td style="padding:4px 0; font-size:12px; font-weight:600; color:#4A453F;">${esc(device)}</td>
        </tr>
      </table>
      <p style="font-size:12.5px; color:#6E665C; margin:0;">
        If this was you, you're all set! If you don't recognize this sign-in, update your password immediately in Account Settings.
      </p>
    `,
    ctaText: 'Review Account Security',
    ctaLink: '/user-settings',
  })
  return sendEmail({
    to,
    subject: 'New Sign-In Alert — Buylence',
    html,
    text: `Hi ${(fullName || 'there').split(' ')[0]}, a new sign-in to your Buylence account occurred on ${when} (${method}).`,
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
        <td style="padding:8px 0; border-bottom:1px solid #F0EAE0; font-size:13px;">
          <strong style="color:#161614;">${esc(item.name)}</strong>
          <div style="font-size:11.5px; color:#7F766B;">&#8358;${Number(item.price).toLocaleString()} / ${esc((item.unitLabel || 'piece').toLowerCase())} &times; ${item.quantity}</div>
        </td>
        <td style="padding:8px 0; border-bottom:1px solid #F0EAE0; text-align:right; font-weight:800; font-size:13px; color:#161614;">
          &#8358;${(Number(item.price) * Number(item.quantity)).toLocaleString()}
        </td>
      </tr>
    `).join('')

    return `
      <div style="border:1px solid #E8E1D6; border-radius:12px; padding:14px 16px; margin-bottom:12px; background:#FFFFFF;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-bottom:6px;">
          <tr>
            <td><strong style="color:#BE6B1A; font-size:13px;">${esc(order.orderNumber)}</strong></td>
            <td align="right" style="font-size:12px; font-weight:700; color:#5A5550;">${esc(order.vendor?.storeName || 'Campus Store')}</td>
          </tr>
        </table>
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0">${itemsHtml}</table>
        <div style="margin-top:10px; font-size:12px; color:#6E665C; text-align:right;">
          Delivery: &#8358;${Number(order.deliveryFee || 0).toLocaleString()} &middot;
          Service: &#8358;${Number(order.serviceFee || 0).toLocaleString()} &middot;
          <strong style="color:#161614; font-size:13px;">Total: &#8358;${Number(order.total || 0).toLocaleString()}</strong>
        </div>
      </div>
    `
  }).join('')

  const deliveryHtml = isBulk
    ? `<strong>&#128230; Bulk Pickup Hub:</strong> ${esc(firstOrder.pickupPointName || firstOrder.deliveryHall)}${firstOrder.pickupSlotLabel ? `<br/><strong>Batch Window:</strong> ${esc(firstOrder.pickupSlotLabel)}` : ''}`
    : `<strong>&#9889; Instant Delivery:</strong> ${esc(firstOrder.deliveryHall)}${firstOrder.deliveryRoom ? ` &middot; ${esc(firstOrder.deliveryRoom)}` : ''}`

  const heading = many
    ? `${orders.length} Orders Confirmed &amp; Secured!`
    : `Order ${esc(firstOrder.orderNumber || '')} Confirmed!`

  const ctaLink = many ? '/orders' : `/orders/${firstOrder.id || ''}`
  const html = wrapEmailLayout({
    badge: 'PAYMENT RECEIVED &middot; ESCROW LOCKED',
    badgeBg: '#F0FDF4',
    badgeColor: '#166534',
    heading,
    subtitle: `Hi ${first}, your payment of ₦${Number(grandTotal).toLocaleString()} via ${methodText} is confirmed and safely held in Buylence Escrow.`,
    bodyHtml: `
      <div style="background:#F0FDF4; border:1px solid #BBF7D0; border-radius:12px; padding:12px 15px; margin:0 0 16px; font-size:13px; color:#166534; line-height:1.6;">
        ${deliveryHtml}
      </div>
      ${orderBlocks}
      <div style="background:#FFF8F2; border:1px solid #F0D9C0; border-radius:12px; padding:12px 15px; font-size:12.5px; color:#7A4F28; line-height:1.6;">
        <strong>What happens next?</strong> The store is preparing your order. Once packed, we'll email your private <strong>6-digit verification code</strong> right to this inbox (and display it on your order page).
      </div>
    `,
    ctaText: 'Track My Order',
    ctaLink,
  })

  return sendEmail({
    to,
    subject: `Order Purchased (${many ? `${orders.length} orders` : firstOrder.orderNumber}) — Buylence`,
    html,
    text: `Hi ${(fullName || 'there').split(' ')[0]}, your payment of ₦${Number(grandTotal).toLocaleString()} is confirmed and held in Escrow. Track your order at ${appUrl(ctaLink)}.`,
  })
}

async function sendVendorNewOrderEmail(to, { vendorName, order }) {
  const isBulk = order.deliveryType === 'BULK'
  const itemsList = (order.items || [])
    .map(i => `<li style="margin-bottom:4px;"><strong>${esc(i.name)}</strong> — ${i.quantity} &times; ${esc(i.unitLabel || 'unit')} (&#8358;${(Number(i.price) * Number(i.quantity)).toLocaleString()})</li>`)
    .join('')

  const html = wrapEmailLayout({
    badge: 'NEW PAID ORDER',
    badgeBg: '#FFF3E4',
    badgeColor: '#9A5412',
    heading: `New Order: ${esc(order.orderNumber)}`,
    subtitle: `Hi ${esc(vendorName || 'Vendor')}, a student just paid into escrow — confirm &amp; start preparing!`,
    bodyHtml: `
      <div style="background:#FAF7F2; border:1px solid #E8E1D6; border-radius:12px; padding:14px 16px; margin-bottom:14px; font-size:13px;">
        <p style="margin:0 0 6px;"><strong>Escrow Funded Total:</strong> <span style="color:#BE6B1A; font-weight:900;">&#8358;${Number(order.total || 0).toLocaleString()}</span></p>
        <p style="margin:0 0 6px;"><strong>Fulfillment:</strong> ${isBulk ? `Bulk Pickup (${esc(order.pickupPointName || order.deliveryHall)}${order.pickupSlotLabel ? ` &middot; ${esc(order.pickupSlotLabel)}` : ''})` : `Instant Delivery to ${esc(order.deliveryHall)}`}</p>
        <p style="margin:0;"><strong>Customer:</strong> ${esc(order.recipientName || order.buyer?.fullName || 'Student')}</p>
      </div>
      ${itemsList ? `<p style="margin:0 0 6px; font-weight:800; font-size:12px; letter-spacing:0.06em; color:#7F766B;">ITEMS TO PACK</p><ul style="margin:0 0 14px; padding-left:18px; font-size:13px;">${itemsList}</ul>` : ''}
      <p style="font-size:12.5px; color:#6E665C; margin:0;">
        Tap below to confirm preparing. Once you mark the order <strong>Ready for Pickup</strong>, your 6-digit pickup code will appear on your Deliveries page.
      </p>
    `,
    ctaText: 'Open Vendor Deliveries',
    ctaLink: '/vendor/delivery',
  })

  return sendEmail({
    to,
    subject: `New Paid Order (${order.orderNumber}) — Buylence`,
    html,
    text: `New paid order ${order.orderNumber} (₦${Number(order.total || 0).toLocaleString()}). Manage it at ${appUrl('/vendor/delivery')}.`,
  })
}

async function sendVendorWelcomeEmail(to, { fullName, storeName, hall }) {
  const first = esc((fullName || 'Vendor').split(' ')[0])
  const html = wrapEmailLayout({
    badge: 'STORE LIVE ON BUYLENCE',
    badgeBg: '#F0FDF4',
    badgeColor: '#166534',
    heading: `${esc(storeName)} is Ready for Orders!`,
    subtitle: `Congrats ${first}! Your store at ${esc(hall)} is now visible to OAU students.`,
    bodyHtml: `
      <ol style="padding-left:18px; margin:0 0 14px; font-size:13.5px; line-height:1.7;">
        <li>Add products with clear photos, unit options (Sachet, Pack, Paint Bucket, Carton) and stock counts.</li>
        <li>Turn on <strong>Special Deals</strong> on select items to get featured on the Flash Deals page.</li>
        <li>You'll get instant in-app &amp; email alerts whenever a paid order arrives.</li>
      </ol>
    `,
    ctaText: 'Go to Vendor Dashboard',
    ctaLink: '/vendor/dashboard',
  })
  return sendEmail({
    to,
    subject: `Your Store "${storeName}" is Live on Buylence!`,
    html,
    text: `Congratulations! Your store "${storeName}" is live on Buylence. Open your Vendor Dashboard at ${appUrl('/vendor/dashboard')}.`,
  })
}

async function sendEscrowReleasedEmail(to, { recipientName, order, role = 'vendor' }) {
  const name = esc(recipientName || 'Partner')
  const html = wrapEmailLayout({
    badge: 'ESCROW RELEASED',
    badgeBg: '#F0FDF4',
    badgeColor: '#166534',
    heading: role === 'vendor' ? 'Payment Released to Your Earnings!' : 'Order Completed!',
    subtitle: role === 'vendor'
      ? `Hi ${name}, the buyer confirmed receipt of order ${esc(order.orderNumber)}.`
      : `Hi ${name}, thanks for confirming receipt of order ${esc(order.orderNumber)}!`,
    bodyHtml: role === 'vendor'
      ? `
        <div style="background:#F0FDF4; border:1px solid #BBF7D0; border-radius:12px; padding:16px; text-align:center; margin:6px 0 14px;">
          <div style="font-size:11px; font-weight:800; letter-spacing:0.1em; color:#166534;">CREDITED TO EARNINGS</div>
          <div style="font-size:28px; font-weight:900; color:#15803D; margin-top:4px;">&#8358;${Number(order.subtotal || order.total || 0).toLocaleString()}</div>
        </div>
      `
      : `
        <p style="margin:0;">Your escrow payment has been released to the vendor. We hope you enjoyed shopping on Buylence!</p>
      `,
    ctaText: role === 'vendor' ? 'View Vendor Earnings' : 'Shop Again',
    ctaLink: role === 'vendor' ? '/vendor/earnings' : '/marketplace',
  })
  return sendEmail({
    to,
    subject: role === 'vendor'
      ? `Escrow Released for ${order.orderNumber} — Buylence`
      : `Order Completed (${order.orderNumber}) — Buylence`,
    html,
    text: role === 'vendor'
      ? `Escrow released for order ${order.orderNumber}. View earnings at ${appUrl('/vendor/earnings')}.`
      : `Order ${order.orderNumber} completed! Thank you for shopping on Buylence.`,
  })
}

async function sendOrderStatusEmail(to, title, statusMessage, detailsLink) {
  const html = wrapEmailLayout({
    badge: 'ORDER STATUS UPDATE',
    badgeBg: '#FFF3E4',
    badgeColor: '#9A5412',
    heading: esc(title),
    bodyHtml: `
      <div style="background:#FAF7F2; border-left:4px solid #BE6B1A; border-radius:8px; padding:14px 16px; margin:6px 0 14px; font-weight:600; color:#161614;">
        ${esc(statusMessage)}
      </div>
      <p style="font-size:13px; color:#6E665C; margin:0;">
        Open your order page anytime to track live progress or view your verification code.
      </p>
    `,
    ctaText: 'View Order Details',
    ctaLink: detailsLink || '/orders',
  })
  return sendEmail({ to, subject: `${title} — Buylence`, html, text: `${title}: ${statusMessage} (${appUrl(detailsLink || '/orders')})` })
}

async function sendVerificationCodeEmail(to, { orderNumber, code, deliveryType, pickupPointName, pickupSlotLabel, orderId, stage = 'ready' }) {
  const isBulk = deliveryType === 'BULK'
  const formatted = String(code).replace(/(\d{3})(\d{3})/, '$1 $2')

  const heading = isBulk
    ? (stage === 'arrived' ? `Ready for Pickup at ${esc(pickupPointName || 'Hub')}!` : `Your Bulk Pickup Code (${esc(orderNumber)})`)
    : (stage === 'picked_up' ? `Rider is On the Way! (${esc(orderNumber)})` : `Your Instant Delivery Code (${esc(orderNumber)})`)

  const subtitle = isBulk
    ? (stage === 'arrived'
      ? `Your order has arrived at ${esc(pickupPointName || 'your selected pickup hub')}${pickupSlotLabel ? ` (${esc(pickupSlotLabel)})` : ''}.`
      : `Your order is packed for ${esc(pickupPointName || 'your pickup hub')}${pickupSlotLabel ? ` (${esc(pickupSlotLabel)})` : ''}. Keep this 6-digit code handy!`)
    : (stage === 'picked_up'
      ? 'Your rider has picked up your order and is heading straight to you.'
      : 'Your order is packed and ready for rider pickup. Keep this 6-digit code private until handover.')

  const html = wrapEmailLayout({
    badge: isBulk ? 'BULK PICKUP CODE' : 'INSTANT DELIVERY CODE',
    badgeBg: isBulk ? '#F0FDF4' : '#FFF3E4',
    badgeColor: isBulk ? '#166534' : '#9A5412',
    heading,
    subtitle,
    bodyHtml: `
      <div style="background:linear-gradient(135deg, #161614 0%, #2B2620 100%); border-radius:16px; padding:24px 20px; text-align:center; margin:8px 0 16px;">
        <div style="font-size:10.5px; font-weight:800; letter-spacing:0.16em; color:#F2C58E; margin-bottom:10px;">
          PRIVATE 6-DIGIT VERIFICATION CODE
        </div>
        <div style="font-size:36px; font-weight:900; letter-spacing:0.24em; color:#FFFFFF; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;">
          ${formatted}
        </div>
        <div style="font-size:11.5px; color:#C4BCB0; margin-top:10px;">
          Order ${esc(orderNumber)}
        </div>
      </div>

      <div style="background:#FAF7F2; border:1px solid #E8E1D6; border-radius:12px; padding:12px 15px; font-size:12.5px; color:#5A5550; line-height:1.6;">
        ${isBulk
          ? `<strong>How to collect:</strong> Show this 6-digit code to the <strong>Pickup Manager</strong> at <strong>${esc(pickupPointName || 'your pickup point')}</strong> only when you are physically collecting your items.`
          : '<strong>Safety reminder:</strong> Share this 6-digit code with your <strong>Rider</strong> only after you have received and checked your items.'}
      </div>
    `,
    ctaText: 'Open Order Page',
    ctaLink: `/orders/${orderId}`,
  })

  return sendEmail({
    to,
    subject: `${isBulk ? 'Your Bulk Pickup Code' : 'Your Delivery Code'} (${orderNumber}) — Buylence`,
    html,
    text: `${orderNumber} Verification Code: ${formatted}. Open order: ${appUrl(`/orders/${orderId}`)}`,
  })
}

async function sendPreferencesUpdatedEmail(to, preferences) {
  const html = wrapEmailLayout({
    badge: 'SETTINGS SAVED',
    badgeBg: '#EFF6FF',
    badgeColor: '#1D4ED8',
    heading: 'Notification Preferences Updated',
    subtitle: 'Your in-app &amp; email alert settings have been saved.',
    bodyHtml: `
      <ul style="padding-left:18px; margin:0; font-size:13px; line-height:1.8;">
        <li><strong>Order Updates:</strong> ${preferences.orderUpdates ? 'Enabled' : 'Disabled'}</li>
        <li><strong>Flash Deals:</strong> ${preferences.flashDeals ? 'Enabled' : 'Disabled'}</li>
        <li><strong>Vendor Messages:</strong> ${preferences.vendorMessages ? 'Enabled' : 'Disabled'}</li>
        <li><strong>Weekly Digest:</strong> ${preferences.weeklyDigest ? 'Enabled' : 'Disabled'}</li>
        <li><strong>Marketing Emails:</strong> ${preferences.marketingEmails ? 'Enabled' : 'Disabled'}</li>
      </ul>
    `,
    ctaText: 'Manage Settings',
    ctaLink: '/user-settings',
  })
  return sendEmail({
    to,
    subject: 'Notification Preferences Updated — Buylence',
    html,
    text: 'Your notification preferences on Buylence have been updated.',
  })
}

async function sendNewsletterWelcomeEmail(to) {
  const html = wrapEmailLayout({
    badge: 'FLASH DEALS VIP',
    badgeBg: '#FFF3E4',
    badgeColor: '#C2410C',
    heading: 'You’re on the Flash Deals List!',
    subtitle: 'Get ready for unbeatable OAU campus discounts every week.',
    bodyHtml: `
      <p style="margin:0 0 12px;">Thanks for joining the <strong>Buylence Flash Deals Newsletter</strong>. You'll be first to hear about:</p>
      <ul style="padding-left:18px; margin:0; font-size:13.5px; line-height:1.7;">
        <li>Saturday morning fresh produce &amp; grocery price drops</li>
        <li>Vendor flash sales &amp; bundle deals across campus</li>
        <li>Low-cost Bulk Pickup specials at OAU hubs &amp; Mayfair</li>
      </ul>
    `,
    ctaText: 'Browse Live Special Deals',
    ctaLink: '/special-deals',
    footerNote: 'You subscribed via Buylence Flash Deals. No spam — only genuine campus deals.',
  })
  return sendEmail({
    to,
    subject: 'Welcome to Buylence Flash Deals!',
    html,
    text: `You're subscribed to Buylence Flash Deals! Browse current deals at ${appUrl('/special-deals')}.`,
  })
}

async function sendNewsletterBroadcastEmail(to, { subject, headline, body, ctaText = 'Shop Flash Deals', ctaLink = '/special-deals' }) {
  const safeBody = esc(body).replace(/\n/g, '<br/>')
  const html = wrapEmailLayout({
    badge: 'FLASH DEALS DROP',
    badgeBg: '#FFF3E4',
    badgeColor: '#C2410C',
    heading: esc(headline || subject),
    bodyHtml: `<p style="line-height:1.75; margin:0;">${safeBody}</p>`,
    ctaText,
    ctaLink,
    footerNote: 'You received this email because you subscribed to Buylence Flash Deals.',
  })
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
