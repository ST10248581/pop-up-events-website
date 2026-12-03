// Event data access (work plan Phase 3). Pages and admin screens only use these functions.
// Reads/writes the `events` table and `event-images` bucket (supabase/migrations/20261130000000_events.sql).
// In dev, without Supabase or with ?preview=, it uses in-memory sample events instead (changes last until reload).

import { supabase } from './supabase'
import { getDevPreview, shouldUseMockData } from './devPreview'
import { createMockEvents } from './mockEvents'

export const EVENT_STATUSES = ['draft', 'published', 'cancelled']
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024
export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']

const EDITABLE_FIELDS = [
  'title', 'category', 'description', 'venue', 'start_at', 'end_at', 'image_url',
  'ticket_price', 'ticket_capacity', 'stall_price', 'stall_capacity', 'status',
]

let mockEvents = null

function usingMock() {
  // Keep the DEV check inline and create sample data only in here: that is what lets production builds drop it.
  if (!import.meta.env.DEV || !shouldUseMockData()) return false
  mockEvents ??= createMockEvents()
  return true
}

export function isPreviewData() {
  return usingMock()
}

function requireSupabase() {
  if (!supabase) throw new Error('Supabase is not configured.')
}

const byStart = (a, b) => new Date(a.start_at) - new Date(b.start_at)

// Still running or yet to start. Events with no end time stay listed for the rest of their start day.
export function isUpcoming(event, now = new Date()) {
  if (event.end_at) return new Date(event.end_at) >= now
  const startOfToday = new Date(now)
  startOfToday.setHours(0, 0, 0, 0)
  return new Date(event.start_at) >= startOfToday
}

// Public: published events that haven't finished, soonest first.
export async function getUpcomingEvents({ limit } = {}) {
  if (usingMock()) {
    const list = mockEvents.filter((e) => e.status === 'published' && isUpcoming(e)).sort(byStart)
    return limit ? list.slice(0, limit) : list
  }
  if (!supabase) return []

  const now = new Date()
  const startOfToday = new Date(now)
  startOfToday.setHours(0, 0, 0, 0)

  let query = supabase
    .from('events')
    .select('*')
    .eq('status', 'published')
    .or(`end_at.gte.${now.toISOString()},and(end_at.is.null,start_at.gte.${startOfToday.toISOString()})`)
    .order('start_at', { ascending: true })
  if (limit) query = query.limit(limit)

  const { data, error } = await query
  if (error) throw error
  return data
}

// Public: one event. RLS returns published and cancelled events to everyone, and drafts to admins.
export async function getEvent(id) {
  if (usingMock()) {
    const event = mockEvents.find((e) => e.id === id) ?? null
    if (event?.status === 'draft' && getDevPreview()?.role !== 'admin') return null
    return event
  }
  if (!supabase) return null

  const { data, error } = await supabase.from('events').select('*').eq('id', id).maybeSingle()
  // An id that isn't a UUID makes Postgres error (22P02); treat it as not found.
  if (error?.code === '22P02') return null
  if (error) throw error
  return data
}

// Admin: every event, newest start first.
export async function getAllEvents() {
  if (usingMock()) return [...mockEvents].sort((a, b) => byStart(b, a))
  requireSupabase()

  const { data, error } = await supabase.from('events').select('*').order('start_at', { ascending: false })
  if (error) throw error
  return data
}

function pickEditable(fields) {
  return Object.fromEntries(EDITABLE_FIELDS.filter((key) => key in fields).map((key) => [key, fields[key]]))
}

// Admin: create (no id) or update an event. Returns the saved row.
export async function saveEvent(id, fields) {
  const values = pickEditable(fields)

  if (usingMock()) {
    const now = new Date().toISOString()
    if (id) {
      const index = mockEvents.findIndex((e) => e.id === id)
      if (index === -1) throw new Error('Event not found.')
      mockEvents[index] = { ...mockEvents[index], ...values, updated_at: now }
      return mockEvents[index]
    }
    const created = { status: 'draft', ...values, id: `mock-${Date.now()}`, created_at: now, updated_at: now }
    mockEvents.push(created)
    return created
  }
  requireSupabase()

  const query = id
    ? supabase.from('events').update(values).eq('id', id)
    : supabase.from('events').insert(values)
  const { data, error } = await query.select().single()
  if (error) throw error
  return data
}

export function setEventStatus(id, status) {
  if (!EVENT_STATUSES.includes(status)) throw new Error(`Unknown status: ${status}`)
  return saveEvent(id, { status })
}

export function validateImage(file) {
  if (!IMAGE_TYPES.includes(file.type)) return 'Please choose a JPG, PNG or WebP image.'
  if (file.size > MAX_IMAGE_BYTES) return 'Images must be 5 MB or smaller.'
  return null
}

// Admin: upload an event image and return its public URL.
export async function uploadEventImage(file) {
  const problem = validateImage(file)
  if (problem) throw new Error(problem)

  // Preview: show the picked file for this session only.
  if (usingMock()) return URL.createObjectURL(file)
  requireSupabase()

  const extension = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[file.type]
  const path = `${crypto.randomUUID()}.${extension}`

  const { error } = await supabase.storage
    .from('event-images')
    .upload(path, file, { contentType: file.type, cacheControl: '31536000' })
  if (error) throw error

  return supabase.storage.from('event-images').getPublicUrl(path).data.publicUrl
}

// ---------------------------------------------------------------------------
// Display helpers
// ---------------------------------------------------------------------------

const TIME_ZONE = 'Africa/Johannesburg'
const dateFormat = new Intl.DateTimeFormat('en-ZA', {
  weekday: 'short', day: 'numeric', month: 'long', year: 'numeric', timeZone: TIME_ZONE,
})
const timeFormat = new Intl.DateTimeFormat('en-ZA', { hour: '2-digit', minute: '2-digit', timeZone: TIME_ZONE })
const dayKey = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE })

export function formatEventDate(event) {
  if (!event.start_at) return 'Date to be announced'
  return dateFormat.format(new Date(event.start_at))
}

export function formatEventTime(event) {
  if (!event.start_at) return null
  const start = new Date(event.start_at)
  if (!event.end_at) return timeFormat.format(start)

  const end = new Date(event.end_at)
  if (dayKey.format(start) === dayKey.format(end)) {
    return `${timeFormat.format(start)} – ${timeFormat.format(end)}`
  }
  return `${timeFormat.format(start)} until ${dateFormat.format(end)}, ${timeFormat.format(end)}`
}

export function formatPrice(amount) {
  if (amount === null || amount === undefined || amount === '') return 'To be announced'
  const value = Number(amount)
  if (value === 0) return 'Free'
  return `R${value.toLocaleString('en-ZA', { minimumFractionDigits: value % 1 ? 2 : 0, maximumFractionDigits: 2 })}`
}
