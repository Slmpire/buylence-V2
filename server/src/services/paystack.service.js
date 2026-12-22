const axios = require('axios')

function getSecretKey() {
  return String(process.env.PAYSTACK_SECRET_KEY || '').trim()
}

function getPublicKey() {
  return String(process.env.PAYSTACK_PUBLIC_KEY || '').trim()
}

function getPaystackMode() {
  const key = getSecretKey()
  if (!key) return 'unconfigured'
  if (key.startsWith('sk_live_')) return 'live'
  if (key.startsWith('sk_test_')) return 'test'
  return 'invalid'
}

function client() {
  const key = getSecretKey()
  if (!key) throw new Error('PAYSTACK_SECRET_KEY is not configured in server .env')
  return axios.create({
    baseURL: 'https://api.paystack.co',
    timeout: 20000,
    headers: {
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
    },
  })
}

// amount must be in KOBO (naira x 100)
async function initializePayment({ email, amount, reference, callback_url, metadata }) {
  const res = await client().post('/transaction/initialize', {
    email,
    amount,
    reference,
    callback_url,
    metadata,
    currency: 'NGN',
    channels: ['card', 'bank', 'ussd', 'bank_transfer', 'mobile_money'],
  })
  return res.data.data // { authorization_url, access_code, reference }
}

async function verifyPayment(reference) {
  const res = await client().get(`/transaction/verify/${encodeURIComponent(reference)}`)
  return res.data.data // { status, amount, currency, reference, ... }
}

async function transferToVendor({ amount, recipientCode, reason, reference }) {
  const res = await client().post('/transfer', {
    source: 'balance', amount, recipient: recipientCode, reason, reference,
  })
  return res.data.data
}

module.exports = {
  getSecretKey,
  getPublicKey,
  getPaystackMode,
  initializePayment,
  verifyPayment,
  transferToVendor,
}
