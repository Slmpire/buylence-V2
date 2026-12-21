const prisma = require('../utils/prisma')
const { notifyUser } = require('../controllers/notification.controller')

// Tell a store it has a new order to prepare
async function notifyVendorOfNewOrder(orderId) {
  try {
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: { vendor: { select: { userId: true } } },
    })
    if (!order?.vendor?.userId) return

    const modeNote = order.deliveryType === 'BULK'
      ? `Bulk Pickup (${order.pickupPointName || order.deliveryHall}${order.pickupSlotLabel ? ` · ${order.pickupSlotLabel}` : ''})`
      : `Instant Delivery to ${order.deliveryHall}`

    await notifyUser(order.vendor.userId, {
      title: `New order (${order.orderNumber})`,
      message: `You have a new ${modeNote} order of ₦${Number(order.total).toLocaleString()}. Confirm it to start preparing.`,
      type: 'ORDER',
      link: '/vendor/delivery',
      category: 'orderUpdates',
    })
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
