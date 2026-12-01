// Dev-only sample vendor data: profiles, product photos and stall bookings.
// Same shapes as vendor_profiles and the tables in supabase/migrations/20261201000000_vendor_photos_and_stalls.sql.
// Only called behind shouldUseMockData(), so it's stripped from production builds.
// 'preview-user' is the logged-in preview account (?preview=vendor or ?preview=pending).

function daysAgo(days) {
  return new Date(Date.now() - days * 86400000).toISOString()
}

// A coloured placeholder "photo" with a label, so the gallery has something to show.
function placeholderImage(label, colour) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400">
    <rect width="400" height="400" fill="${colour}"/>
    <text x="200" y="210" font-family="sans-serif" font-size="28" fill="white" text-anchor="middle">${label}</text>
  </svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

// Business names for the admin stall bookings list (real data comes from vendor_onboarding_applications).
const KIDS_DAY_FILLERS = 19

export function createMockVendorDirectory() {
  const directory = {
  'preview-user': { business_name: 'Preview Crafts & Co', contact_name: 'Thandi Preview', business_email: 'preview@example.com' },
  'preview-vendor-1': { business_name: 'Preview Crafts & Co', contact_name: 'Thandi Preview', business_email: 'hello@previewcrafts.example' },
  'preview-vendor-2': { business_name: 'Legacy Bakes', contact_name: 'Sipho Example', business_email: 'orders@legacybakes.example' },
  'sample-vendor-1': { business_name: 'Coastal Candles', contact_name: 'Ayesha Sample', business_email: 'hi@coastalcandles.example' },
  'sample-vendor-2': { business_name: 'Bunny Chow Corner', contact_name: 'Rajesh Sample', business_email: 'eat@bunnychow.example' },
  }
  for (let i = 1; i <= KIDS_DAY_FILLERS; i += 1) {
    directory[`filler-vendor-${i}`] = { business_name: `Sample Stall ${i}`, contact_name: null, business_email: null }
  }
  return directory
}

export function createMockVendorProfile(userId) {
  return {
    user_id: userId,
    business_name: 'Preview Crafts & Co',
    contact_name: 'Thandi Preview',
    email: 'hello@previewcrafts.example',
    phone: '082 000 0000',
    description: 'Handmade candles, soaps and gift hampers.',
  }
}

export function createMockVendorPhotos() {
  const photo = (id, vendorId, label, colour, caption, age) => ({
    id,
    vendor_id: vendorId,
    storage_path: `${vendorId}/${id}.png`,
    caption,
    created_at: daysAgo(age),
    url: placeholderImage(label, colour),
  })

  return [
    photo('mock-photo-1', 'preview-user', 'Candles', '#0F4D4A', 'Soy candles in reusable jars', 6),
    photo('mock-photo-2', 'preview-user', 'Soaps', '#D4AF37', 'Goat milk soap bars', 5),
    photo('mock-photo-3', 'preview-vendor-1', 'Candles', '#0F4D4A', 'Soy candles in reusable jars', 3),
    photo('mock-photo-4', 'preview-vendor-1', 'Hampers', '#8B2E3C', 'Festive gift hampers', 3),
    photo('mock-photo-5', 'preview-vendor-1', 'Soaps', '#D4AF37', null, 2),
    photo('mock-photo-6', 'preview-vendor-2', 'Rusks', '#7A5F0E', 'Buttermilk rusks', 1),
  ]
}

export function createMockStallBookings() {
  const booking = (id, eventId, vendorId, status, paid, age) => ({
    id,
    event_id: eventId,
    vendor_id: vendorId,
    status,
    paid,
    created_at: daysAgo(age),
    updated_at: daysAgo(age),
  })

  const bookings = [
    booking('mock-booking-1', 'mock-treasure-patch', 'preview-user', 'confirmed', true, 10),
    booking('mock-booking-2', 'mock-treasure-patch', 'sample-vendor-1', 'requested', false, 2),
    booking('mock-booking-3', 'mock-treasure-patch', 'sample-vendor-2', 'confirmed', false, 4),
    booking('mock-booking-4', 'mock-festive-night', 'sample-vendor-1', 'cancelled', false, 8),
  ]

  // Kids Fun Day (20 stalls) is nearly full, to show the "1 stall left" and sold-out states.
  for (let i = 1; i <= KIDS_DAY_FILLERS; i += 1) {
    bookings.push(booking(`mock-kids-${i}`, 'mock-kids-day', `filler-vendor-${i}`, i % 3 ? 'confirmed' : 'requested', i % 2 === 0, 20 - i))
  }

  return bookings
}
