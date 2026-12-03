// Dev-only sample tickets, used by tickets.js when Supabase isn't connected (or with ?preview=).
// Same shape as the `tickets` table in supabase/migrations/20261202000000_orders_and_tickets.sql.
// Only called behind shouldUseMockData(), so it's stripped from production builds.
// 'preview-user' is the logged-in preview account (?preview=customer). Event ids match src/mockEvents.js.
//
// Codes to try on /scan?preview=admin with "The Treasure Patch Market" selected:
//   TREA-SURE-2345  valid (the first scan accepts it, the next says already used)
//   USED-TKET-2345  already used
//   KDSD-AYXX-2345  wrong event (Kids Fun Day)
//   CANC-LLED-2345  void (event cancelled)
//   anything else   invalid

function hoursAgo(hours) {
  return new Date(Date.now() - hours * 3600000).toISOString()
}

export function createMockTickets() {
  const ticket = (code, eventId, userId, orderId, status = 'valid', usedHoursAgo = null) => ({
    id: `mock-ticket-${code}`,
    order_id: orderId,
    event_id: eventId,
    user_id: userId,
    code,
    status,
    used_at: usedHoursAgo === null ? null : hoursAgo(usedHoursAgo),
    used_by: usedHoursAgo === null ? null : 'preview-admin',
    created_at: hoursAgo(72),
  })

  return [
    // The preview customer's tickets
    ticket('TREASURE2345', 'mock-treasure-patch', 'preview-user', 'mock-order-1'),
    ticket('TREASURE6789', 'mock-treasure-patch', 'preview-user', 'mock-order-1'),
    ticket('NGHTMRKT2345', 'mock-festive-night', 'preview-user', 'mock-order-2'),
    ticket('CANCLLED2345', 'mock-rained-out', 'preview-user', 'mock-order-3', 'void'),
    // Other customers, for trying the scanner
    ticket('USEDTKET2345', 'mock-treasure-patch', 'sample-customer-1', 'mock-order-4', 'used', 0.5),
    ticket('KDSDAYXX2345', 'mock-kids-day', 'sample-customer-2', 'mock-order-5'),
  ]
}
