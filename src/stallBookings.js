// Stall bookings (work plan Phase 4.4). Screens only use these functions.
// Vendors book and cancel through the book_stall / cancel_stall_booking database functions; admins update
// the `stall_bookings` table directly (supabase/migrations/20261201000000_vendor_photos_and_stalls.sql).
// The database enforces the rules (approved vendors only, published upcoming events, stall capacity);
// the preview copies of those checks below only exist so the screens behave the same in dev.

import { supabase } from './supabase'
import { getDevPreview, shouldUseMockData } from './devPreview'
import { getAllEvents, getEvent, getUpcomingEvents } from './events'
import { createMockStallBookings, createMockVendorDirectory } from './mockVendorData'

export const BOOKING_STATUSES = ['requested', 'confirmed', 'cancelled']
export const BOOKING_STATUS_LABELS = { requested: 'Requested', confirmed: 'Confirmed', cancelled: 'Cancelled' }

let mockBookings = null
let mockDirectory = null

function usingMock() {
  // Keep the DEV check inline and create sample data only in here: that is what lets production builds drop it.
  if (!import.meta.env.DEV || !shouldUseMockData()) return false
  // Sample data is only created in here, so production builds drop it along with this branch.
  mockBookings ??= createMockStallBookings()
  mockDirectory ??= createMockVendorDirectory()
  return true
}

function requireSupabase() {
  if (!supabase) throw new Error('Supabase is not configured.')
}

const isActive = (booking) => booking.status !== 'cancelled'
const newestFirst = (a, b) => new Date(b.created_at) - new Date(a.created_at)

function stallsLeft(event, taken) {
  if (event.stall_capacity === null || event.stall_capacity === undefined) return null
  return Math.max(event.stall_capacity - taken, 0)
}

// { [event_id]: number of active bookings } for published events.
async function getStallsTaken() {
  if (usingMock()) {
    const counts = {}
    for (const booking of mockBookings.filter(isActive)) {
      counts[booking.event_id] = (counts[booking.event_id] ?? 0) + 1
    }
    return counts
  }
  requireSupabase()

  const { data, error } = await supabase.rpc('stall_availability')
  if (error) throw error
  return Object.fromEntries(data.map((row) => [row.event_id, row.stalls_taken]))
}

// Vendor: upcoming published events that take stall bookings, with `stalls_taken` and `stalls_left`.
export async function getBookableEvents() {
  const [events, taken] = await Promise.all([getUpcomingEvents(), getStallsTaken()])
  return events
    .filter((event) => event.stall_capacity !== null && event.stall_capacity !== undefined)
    .map((event) => {
      const count = taken[event.id] ?? 0
      return { ...event, stalls_taken: count, stalls_left: stallsLeft(event, count) }
    })
}

// Vendor: their own bookings, newest first, each with its `event`.
export async function getMyStallBookings(vendorId) {
  if (usingMock()) {
    const events = await getAllEvents()
    return mockBookings
      .filter((b) => b.vendor_id === vendorId)
      .sort(newestFirst)
      .map((b) => ({ ...b, event: events.find((e) => e.id === b.event_id) ?? null }))
  }
  requireSupabase()

  const { data, error } = await supabase
    .from('stall_bookings')
    .select('*, event:events(*)')
    .eq('vendor_id', vendorId)
    .order('created_at', { ascending: false })
  if (error) throw error
  return data
}

// Preview-only copy of the stall_bookings_enforce_rules trigger.
async function mockCheckCanTakeStall(eventId, { vendorId, ignoreBookingId } = {}) {
  const event = await getEvent(eventId)
  if (!event) throw new Error('That event does not exist.')
  if (event.status !== 'published') throw new Error('Stall booking is only open for published events.')
  if (new Date(event.end_at ?? event.start_at) < new Date()) throw new Error('This event has already finished.')
  if (event.stall_capacity === null || event.stall_capacity === undefined) {
    throw new Error('Stall booking is not open for this event yet.')
  }
  const active = mockBookings.filter((b) => b.event_id === eventId && isActive(b) && b.id !== ignoreBookingId)
  if (vendorId && active.some((b) => b.vendor_id === vendorId)) {
    throw new Error('You already have a booking for this event.')
  }
  if (active.length >= event.stall_capacity) throw new Error('Sorry, all stalls for this event are booked.')
}

// Vendor: request a stall at an event. Returns the new booking.
export async function bookStall(vendorId, eventId) {
  if (usingMock()) {
    if (getDevPreview()?.role !== 'vendor') throw new Error('Only approved vendors can book stalls.')
    await mockCheckCanTakeStall(eventId, { vendorId })
    const now = new Date().toISOString()
    const booking = {
      id: `mock-booking-${Date.now()}`,
      event_id: eventId,
      vendor_id: vendorId,
      status: 'requested',
      paid: false,
      created_at: now,
      updated_at: now,
    }
    mockBookings.push(booking)
    return booking
  }
  requireSupabase()

  const { data, error } = await supabase.rpc('book_stall', { p_event_id: eventId })
  if (error) throw error
  return data
}

// Vendor: cancel one of their own bookings while it's still a request.
export async function cancelMyStallBooking(bookingId) {
  if (usingMock()) {
    const booking = mockBookings.find((b) => b.id === bookingId)
    if (!booking || booking.status !== 'requested') {
      throw new Error('Only booking requests that have not been confirmed can be cancelled here. Please contact us.')
    }
    Object.assign(booking, { status: 'cancelled', updated_at: new Date().toISOString() })
    return booking
  }
  requireSupabase()

  const { data, error } = await supabase.rpc('cancel_stall_booking', { p_booking_id: bookingId })
  if (error) throw error
  return data
}

// Business details for each vendor id, from their latest application.
// TODO(Phase 1.6): assumes vendor_onboarding_applications.user_id, like the vendor status lookup in App.jsx.
async function getVendorDirectory(vendorIds) {
  if (usingMock()) return mockDirectory
  if (vendorIds.length === 0) return {}

  const { data, error } = await supabase
    .from('vendor_onboarding_applications')
    .select('*')
    .in('user_id', vendorIds)
    .order('created_at', { ascending: true })
  if (error) {
    // Bookings are still useful without names, so don't fail the whole page.
    console.warn('Could not load vendor names for stall bookings:', error)
    return {}
  }
  // Oldest first, so the latest application per vendor wins.
  return Object.fromEntries(data.map((application) => [application.user_id, application]))
}

// Admin: every booking for an event, with `vendor` business details where available.
export async function getEventStallBookings(eventId) {
  let bookings
  if (usingMock()) {
    bookings = mockBookings.filter((b) => b.event_id === eventId)
  } else {
    requireSupabase()
    const { data, error } = await supabase
      .from('stall_bookings')
      .select('*')
      .eq('event_id', eventId)
      .order('created_at', { ascending: true })
    if (error) throw error
    bookings = data
  }

  const directory = await getVendorDirectory([...new Set(bookings.map((b) => b.vendor_id))])
  const order = { requested: 0, confirmed: 1, cancelled: 2 }
  return bookings
    .map((b) => ({ ...b, vendor: directory[b.vendor_id] ?? null }))
    .sort((a, b) => order[a.status] - order[b.status] || new Date(a.created_at) - new Date(b.created_at))
}

// Admin: change a booking's status and/or paid flag. Returns the saved booking.
export async function updateStallBooking(bookingId, changes) {
  const values = {}
  if ('status' in changes) {
    if (!BOOKING_STATUSES.includes(changes.status)) throw new Error(`Unknown status: ${changes.status}`)
    values.status = changes.status
  }
  if ('paid' in changes) values.paid = Boolean(changes.paid)

  if (usingMock()) {
    const booking = mockBookings.find((b) => b.id === bookingId)
    if (!booking) throw new Error('Booking not found.')
    if (booking.status === 'cancelled' && values.status && values.status !== 'cancelled') {
      await mockCheckCanTakeStall(booking.event_id, { vendorId: booking.vendor_id, ignoreBookingId: booking.id })
    }
    Object.assign(booking, values, { updated_at: new Date().toISOString() })
    return booking
  }
  requireSupabase()

  const { data, error } = await supabase
    .from('stall_bookings')
    .update(values)
    .eq('id', bookingId)
    .select()
    .single()
  if (error?.code === '23505') throw new Error('This vendor already has another active booking for this event.')
  if (error) throw error
  return data
}

export function isStallPreviewData() {
  return usingMock()
}
