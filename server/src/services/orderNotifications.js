const prisma = require('../utils/prisma')
const { notifyUser } = require('../controllers/notification.controller')
const { sendVendorNewOrderEmail } = require('./emailService')

// Tell a store it has a new paid order to prepare (In-App + rich HTML email)
async function notifyVendorOfNewOrder(orderId) {
  try {
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: {
        items: true,
        buyer: { select: { fullName: true } },
        vendor: { select: { userId: true, storeName: true, user: { select: { email: true } } } },
      },
    })
    if (!order?.vendor?.userId) return

    const modeNote = order.deliveryType === 'BULK'
      ? `Bulk Pickup (${order.pickupPointName || order.deliveryHall}${order.pickupSlotLabel ? ` · ${order.pickupSlotLabel}` : ''})`
      : `Instant Delivery to ${order.deliveryHall}`

    // Create in-app notification (skipEmail because we send the rich itemized vendor email below)
    await notifyUser(order.vendor.userId, {
      title: `New order (${order.orderNumber})`,
      message: `You have a new ${modeNote} order of ₦${Number(order.total).toLocaleString()}. Confirm it to start preparing.`,
      type: 'ORDER',
      link: '/vendor/delivery',
      category: 'orderUpdates',
      skipEmail: true,
    })

    if (order.vendor.user?.email) {
      await sendVendorNewOrderEmail(order.vendor.user.email, {
        vendorName: order.vendor.storeName,
        order,
      })
    }
  } catch (err) {
    console.error('Could not notify vendor:', err.message)
  }
}

// Tell active riders when an INSTANT order is ready for pickup
async function notifyRidersOfPickup(orderId) {
  try {
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: { vendor: { select: { storeName: true } } },
    })
    if (!order) return

    // Bulk delivery orders are handled by the fixed shuttle + Pickup Managers, not individual rider claims
    if (order.deliveryType === 'BULK') {
      await notifyPickupManagersOfBatchOrder(order)
      return
    }

    const riders = await prisma.rider.findMany({
      where: { isActive: true },
      select: { userId: true },
    })

    await Promise.all(riders.map(r =>
      notifyUser(r.userId, {
        title: `Instant pickup available (${order.orderNumber})`,
        message: `${order.vendor?.storeName || 'A store'} has an Instant Delivery order ready for ${order.deliveryHall}.`,
        type: 'ORDER',
        link: '/rider/dashboard',
        category: 'orderUpdates',
      }).catch(() => {})
    ))
  } catch (err) {
    console.error('Could not notify riders:', err.message)
  }
}

// Tell Pickup Managers assigned to the destination hub that a Bulk order is packed and incoming
async function notifyPickupManagersOfBatchOrder(order) {
  try {
    if (!order.pickupPointId) return
    const managers = await prisma.pickupManager.findMany({
      where: { pickupPointId: order.pickupPointId, isActive: true },
      select: { userId: true },
    })
    await Promise.all(managers.map(m =>
      notifyUser(m.userId, {
        title: `Incoming bulk batch (${order.orderNumber})`,
        message: `${order.vendor?.storeName || 'A store'} marked an order ready for ${order.pickupPointName || 'your hub'}${order.pickupSlotLabel ? ` (${order.pickupSlotLabel})` : ''}.`,
        type: 'ORDER',
        link: '/pickup-manager/dashboard',
        category: 'orderUpdates',
      }).catch(() => {})
    ))
  } catch (err) {
    console.error('Could not notify pickup managers:', err.message)
  }
}

module.exports = { notifyVendorOfNewOrder, notifyRidersOfPickup, notifyPickupManagersOfBatchOrder }
