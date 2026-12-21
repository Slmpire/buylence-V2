const prisma = require('../src/utils/prisma')
const { DEFAULT_LOCATIONS, DEFAULT_PICKUP_POINTS } = require('../src/services/deliveryPricing.service')

async function main() {
  console.log('Seeding OAU Campus & Ile-Ife locations with accurate GPS coordinates...')
  for (const loc of DEFAULT_LOCATIONS) {
    const { zone, ...data } = loc
    await prisma.location.upsert({
      where: { name: data.name },
      update: {
        latitude: data.latitude,
        longitude: data.longitude,
        area: data.area,
        type: data.type,
      },
      create: data,
    })
    console.log(`  ✓ ${data.name} (${data.latitude}, ${data.longitude})`)
  }

  console.log('\nSeeding Central Bulk Delivery Pickup Points (Campus + Mayfair)...')
  for (const pt of DEFAULT_PICKUP_POINTS) {
    await prisma.pickupPoint.upsert({
      where: { code: pt.code },
      update: {
        name: pt.name,
        area: pt.area,
        zone: pt.zone,
        address: pt.address,
        landmark: pt.landmark,
        latitude: pt.latitude,
        longitude: pt.longitude,
        bulkFee: pt.bulkFee,
      },
      create: pt,
    })
    console.log(`  ✓ ${pt.name} [${pt.zone}] — ₦${pt.bulkFee}`)
  }

  console.log('\nDone!')
}

main()
  .catch((err) => {
    console.error('Seed failed:', err)
    process.exitCode = 1
  })
  .finally(async () => {
    await prisma.$disconnect()
    process.exit()
  })
