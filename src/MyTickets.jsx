import { Link } from 'react-router-dom'
import { formatEventDate, formatEventTime, isUpcoming } from './events'
import { TICKET_STATUS_LABELS, formatTicketCode, getMyTickets } from './tickets'
import TicketQR from './TicketQR'
import useLoad from './useLoad'

const BADGE_CLASS = { valid: 'published', used: 'draft', void: 'cancelled' }

const usedTimeFormat = new Intl.DateTimeFormat('en-ZA', {
  day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Johannesburg',
})

function isCurrent(ticket) {
  return ticket.event && ticket.event.status !== 'cancelled' && isUpcoming(ticket.event)
}

// Upcoming tickets, one group per event, in event order.
function groupByEvent(tickets) {
  const groups = new Map()
  for (const ticket of tickets) {
    if (!groups.has(ticket.event_id)) groups.set(ticket.event_id, { event: ticket.event, tickets: [] })
    groups.get(ticket.event_id).tickets.push(ticket)
  }
  return [...groups.values()]
}

function TicketCard({ ticket, number, total }) {
  const code = formatTicketCode(ticket.code)
  return (
    <li className={`ticket-card ${ticket.status}`}>
      <div className="ticket-card-top">
        <span className="ticket-number">Ticket {number} of {total}</span>
        <span className={`status-badge ${BADGE_CLASS[ticket.status]}`}>{TICKET_STATUS_LABELS[ticket.status]}</span>
      </div>
      {ticket.status === 'valid' ? (
        <TicketQR code={ticket.code} label={`QR code for ticket ${code}`} />
      ) : (
        <p className="ticket-unavailable">
          {ticket.status === 'used'
            ? `Checked in ${ticket.used_at ? usedTimeFormat.format(new Date(ticket.used_at)) : ''}`
            : 'This ticket is no longer valid.'}
        </p>
      )}
      <p className="ticket-code">{code}</p>
    </li>
  )
}

// "My Tickets" panel on /account (work plan 5.5). QR codes are shown at the gate and read by /scan.
export default function MyTickets({ user }) {
  const { data: tickets, loading, error } = useLoad(() => getMyTickets(user.id), [user.id])

  if (loading) return <p className="account-panel-hint">Loading your tickets...</p>
  if (error) return <p className="register-message">Could not load your tickets: {error.message}</p>

  const current = tickets.filter(isCurrent)
  const past = tickets.filter((t) => !isCurrent(t))

  if (tickets.length === 0) {
    return (
      <>
        <p>You don't have any tickets yet.</p>
        <p className="account-panel-hint">
          Tickets you buy for our events will appear here, ready to show at the gate.
        </p>
        <Link to="/events" className="primary-button">Browse Events</Link>
      </>
    )
  }

  return (
    <>
      {current.length === 0 ? (
        <p className="account-panel-hint">You don't have tickets for any upcoming events.</p>
      ) : (
        <>
          <p className="account-panel-hint">
            Show each QR code at the gate. Every ticket lets one person in and can only be scanned once.
          </p>
          {groupByEvent(current).map(({ event, tickets: group }) => {
            const time = formatEventTime(event)
            return (
              <div className="ticket-event" key={event.id}>
                <h3><Link to={`/events/${event.id}`}>{event.title}</Link></h3>
                <p className="account-panel-hint">
                  {formatEventDate(event)}
                  {time && ` · ${time}`}
                  {event.venue && ` · ${event.venue}`}
                </p>
                <ul className="ticket-list">
                  {group.map((ticket, index) => (
                    <TicketCard key={ticket.id} ticket={ticket} number={index + 1} total={group.length} />
                  ))}
                </ul>
              </div>
            )
          })}
        </>
      )}

      {past.length > 0 && (
        <details className="past-tickets">
          <summary>Past and cancelled ({past.length})</summary>
          <ul className="admin-event-list">
            {past.map((ticket) => (
              <li className="admin-event" key={ticket.id}>
                <span className={`status-badge ${BADGE_CLASS[ticket.status]}`}>{TICKET_STATUS_LABELS[ticket.status]}</span>
                <h2>{ticket.event?.title ?? 'Event unavailable'}</h2>
                <p>
                  {ticket.event && formatEventDate(ticket.event)}
                  {ticket.event?.status === 'cancelled' && ' · This event was cancelled'}
                </p>
                <p className="ticket-code small">{formatTicketCode(ticket.code)}</p>
              </li>
            ))}
          </ul>
        </details>
      )}

      <Link to="/events" className="primary-button">Browse Events</Link>
    </>
  )
}
