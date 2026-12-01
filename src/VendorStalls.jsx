import { useState } from 'react'
import { Link } from 'react-router-dom'
import { formatEventDate, formatEventTime, formatPrice } from './events'
import {
  BOOKING_STATUS_LABELS, bookStall, cancelMyStallBooking, getBookableEvents, getMyStallBookings, isStallPreviewData,
} from './stallBookings'
import useLoad from './useLoad'

const BADGE_CLASS = { requested: 'pending', confirmed: 'published', cancelled: 'cancelled' }

function stallsLeftText(event) {
  if (event.stalls_left === 0) return 'Fully booked'
  return `${event.stalls_left} of ${event.stall_capacity} stall${event.stall_capacity === 1 ? '' : 's'} left`
}

// /vendor/stalls: approved vendors request stalls and see their bookings (work plan 4.4).
export default function VendorStalls({ user }) {
  const load = () => Promise.all([getBookableEvents(), getMyStallBookings(user.id)])
  const { data, loading, error, reload } = useLoad(load, [user.id])
  const [busyId, setBusyId] = useState(null)
  const [message, setMessage] = useState('')

  const previewNote = isStallPreviewData() ? ' (Preview only: changes last until you reload.)' : ''

  async function run(id, action, success) {
    setBusyId(id)
    setMessage('')
    try {
      await action()
      setMessage(success + previewNote)
      reload()
    } catch (err) {
      setMessage(err.message)
    }
    setBusyId(null)
  }

  function handleBook(event) {
    run(event.id, () => bookStall(user.id, event.id), `Stall requested for "${event.title}". We'll be in touch to confirm it.`)
  }

  function handleCancel(booking) {
    if (!window.confirm(`Cancel your stall request for "${booking.event?.title ?? 'this event'}"?`)) return
    run(booking.id, () => cancelMyStallBooking(booking.id), 'Your stall request has been cancelled.')
  }

  if (loading && !data) return <p className="status-message">Loading stalls...</p>
  if (error) return <p className="status-message">Could not load stall bookings: {error.message}</p>

  const [events, bookings] = data
  const activeByEvent = Object.fromEntries(
    bookings.filter((b) => b.status !== 'cancelled').map((b) => [b.event_id, b])
  )

  return (
    <section className="register-page vendor-page">
      <div className="register-card vendor-dashboard">
        <Link to="/vendor" className="back-link">← Vendor dashboard</Link>
        <p className="eyebrow">STALL BOOKING</p>
        <h1>Book a Stall</h1>
        <p>Request a stall at an upcoming market. Our team will confirm your booking and be in touch about payment.</p>

        {message && <p className="register-message">{message}</p>}

        {events.length === 0 ? (
          <p className="account-panel-hint">No markets are taking stall bookings right now. Check back soon!</p>
        ) : (
          <ul className="admin-event-list">
            {events.map((event) => {
              const existing = activeByEvent[event.id]
              const time = formatEventTime(event)
              return (
                <li className="admin-event" key={event.id}>
                  <h2><Link to={`/events/${event.id}`}>{event.title}</Link></h2>
                  <p>
                    {formatEventDate(event)}
                    {time && ` · ${time}`}
                    {event.venue && ` · ${event.venue}`}
                  </p>
                  <p className="stall-meta">
                    <strong>{formatPrice(event.stall_price)}</strong> per stall · {stallsLeftText(event)}
                  </p>

                  <div className="event-actions">
                    {existing ? (
                      <span className={`status-badge ${BADGE_CLASS[existing.status]}`}>
                        {BOOKING_STATUS_LABELS[existing.status]}
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={busyId !== null || event.stalls_left === 0}
                        onClick={() => handleBook(event)}
                      >
                        {busyId === event.id ? 'Requesting...' : event.stalls_left === 0 ? 'Fully Booked' : 'Request a Stall'}
                      </button>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      <div className="register-card vendor-dashboard">
        <h2 className="card-heading">My bookings</h2>

        {bookings.length === 0 ? (
          <p className="account-panel-hint">You haven't booked any stalls yet.</p>
        ) : (
          <ul className="admin-event-list">
            {bookings.map((booking) => (
              <li className="admin-event" key={booking.id}>
                <span className={`status-badge ${BADGE_CLASS[booking.status]}`}>{BOOKING_STATUS_LABELS[booking.status]}</span>
                {booking.status !== 'cancelled' && (
                  <span className={`status-badge ${booking.paid ? 'published' : 'draft'} paid-badge`}>
                    {booking.paid ? 'Paid' : 'Not paid'}
                  </span>
                )}
                <h2>
                  {booking.event ? <Link to={`/events/${booking.event.id}`}>{booking.event.title}</Link> : 'Event unavailable'}
                </h2>
                {booking.event && (
                  <p>
                    {formatEventDate(booking.event)}
                    {booking.event.status === 'cancelled' && ' · This event has been cancelled'}
                  </p>
                )}
                <p className="account-panel-hint">Requested {new Date(booking.created_at).toLocaleDateString()}</p>

                {booking.status === 'requested' && (
                  <div className="event-actions">
                    <button
                      type="button"
                      className="danger-button"
                      disabled={busyId !== null}
                      onClick={() => handleCancel(booking)}
                    >
                      {busyId === booking.id ? 'Cancelling...' : 'Cancel Request'}
                    </button>
                  </div>
                )}
                {booking.status === 'confirmed' && (
                  <p className="account-panel-hint">
                    Need to cancel a confirmed stall?{' '}
                    <a href={`mailto:popupeventsdbn@gmail.com?subject=${encodeURIComponent('Stall booking: ' + (booking.event?.title ?? ''))}`}>
                      Contact us
                    </a>.
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
