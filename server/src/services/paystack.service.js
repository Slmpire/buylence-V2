const axios = require('axios')

function cleanEnvValue(raw) {
  return String(raw || '')
    .trim()
    .replace(/^["']+|["']+$/g, '')
    .trim()
}

function getSecretKey() {
  return cleanEnvValue(process.env.PAYSTACK_SECRET_KEY || process.env.PAYSTACK_LIVE_SECRET_KEY)
}

function getPublicKey() {
  return cleanEnvValue(process.env.PAYSTACK_PUBLIC_KEY || process.env.PAYSTACK_LIVE_PUBLIC_KEY)
}

function getPaystackMode() {
  const key = getSecretKey()
  if (!key) return 'unconfigured'
  if (key.startsWith('sk_live_')) return 'live'
  if (key.startsWith('sk_test_')) return 'test'
  return 'invalid'
}

function getPaystackDiagnostics() {
  const secret = getSecretKey()
  const pub = getPublicKey()
  const mode = getPaystackMode()
  const secretType = secret.startsWith('sk_live_') ? 'sk_live' : secret.startsWith('sk_test_') ? 'sk_test' : secret ? 'invalid' : 'missing'
  const publicType = pub.startsWith('pk_live_') ? 'pk_live' : pub.startsWith('pk_test_') ? 'pk_test' : pub ? 'invalid' : 'missing'
  const mismatch =
    (secretType === 'sk_live' && publicType === 'pk_test') ||
    (secretType === 'sk_test' && publicType === 'pk_live')

  return { mode, secretType, publicType, mismatch }
}

function client() {
  const key = getSecretKey()
  if (!key) throw new Error('PAYSTACK_SECRET_KEY is not configured in server environment variables')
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
  getPaystackDiagnostics,
  initializePayment,
  verifyPayment,
  transferToVendor,
}
