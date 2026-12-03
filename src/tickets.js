// Tickets (work plan Phase 5.2 / 5.5 and Phase 6). Screens only use these functions.
// Reads the `tickets` table and calls redeem_ticket() (supabase/migrations/20261202000000_orders_and_tickets.sql).
// Tickets are only ever created on the server by the payment webhook, so there's no "create" here.
// In dev, without Supabase or with ?preview=, it uses in-memory sample tickets (changes last until reload);
// the preview copy of redeem_ticket below only exists so the scan page behaves the same in dev.

import { supabase } from './supabase'
import { getDevPreview, shouldUseMockData } from './devPreview'
import { getAllEvents } from './events'
import { createMockTickets } from './mockTickets'

export const TICKET_STATUS_LABELS = { valid: 'Valid', used: 'Used', void: 'Void' }

let mockTickets = null

function usingMock() {
  // Keep the DEV check inline and create sample data only in here: that is what lets production builds drop it.
  if (!import.meta.env.DEV || !shouldUseMockData()) return false
  mockTickets ??= createMockTickets()
  return true
}

export function isTicketPreviewData() {
  return usingMock()
}

function requireSupabase() {
  if (!supabase) throw new Error('Supabase is not configured.')
}

// What a scanner or a person typed -> the stored form: upper case, no spaces or dashes.
export function normalizeTicketCode(raw) {
  return String(raw ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '')
}

// 7KQM4TXR9WHC -> 7KQM-4TXR-9WHC, easier to read out or type.
export function formatTicketCode(code) {
  return normalizeTicketCode(code).replace(/(.{4})(?=.)/g, '$1-')
}

// Customer: their tickets, each with its `event` (null if the event was unpublished).
export async function getMyTickets(userId) {
  let tickets
  if (usingMock()) {
    const events = await getAllEvents()
    tickets = mockTickets
      .filter((t) => t.user_id === userId)
      .map((t) => ({ ...t, event: events.find((e) => e.id === t.event_id) ?? null }))
  } else {
    requireSupabase()
    const { data, error } = await supabase
      .from('tickets')
      .select('*, event:events(*)')
      .eq('user_id', userId)
    if (error) throw error
    tickets = data
  }

  return tickets.sort(
    (a, b) => new Date(a.event?.start_at ?? 0) - new Date(b.event?.start_at ?? 0) || a.code.localeCompare(b.code)
  )
}

// Preview-only copy of the redeem_ticket() database function.
async function mockRedeem(code, eventId) {
  if (getDevPreview()?.role !== 'admin') throw new Error('Only admins can scan tickets.')
  const events = await getAllEvents()
  const titleOf = (id) => events.find((e) => e.id === id)?.title ?? null

  const ticket = mockTickets.find((t) => t.code === code)
  if (!ticket) return { result: 'invalid', code }

  const base = { code, ticket_id: ticket.id, event_id: ticket.event_id, event_title: titleOf(ticket.event_id) }
  if (ticket.event_id !== eventId) return { ...base, result: 'wrong_event', used_at: ticket.used_at }
  if (ticket.status === 'used') return { ...base, result: 'already_used', used_at: ticket.used_at }
  if (ticket.status === 'void') return { ...base, result: 'void', used_at: null }

  Object.assign(ticket, { status: 'used', used_at: new Date().toISOString(), used_by: getDevPreview().user.id })
  return { ...base, result: 'valid', used_at: ticket.used_at }
}

// Admin: check a ticket in at the gate. Marks it used if it's valid for this event.
// Returns { result: 'valid' | 'already_used' | 'wrong_event' | 'void' | 'invalid', code, event_title, used_at, ... }
export async function redeemTicket(rawCode, eventId) {
  const code = normalizeTicketCode(rawCode)
  if (!code) return { result: 'invalid', code }

  if (usingMock()) return mockRedeem(code, eventId)
  requireSupabase()

  const { data, error } = await supabase.rpc('redeem_ticket', { p_code: code, p_event_id: eventId })
  if (error) throw error
  return data
}
