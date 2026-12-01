import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { formatEventDate, formatPrice, getEvent } from './events'
import { BOOKING_STATUS_LABELS, getEventStallBookings, isStallPreviewData, updateStallBooking } from './stallBookings'
import useLoad from './useLoad'

const BADGE_CLASS = { requested: 'pending', confirmed: 'published', cancelled: 'cancelled' }

// /admin/events/:id/stalls: confirm, cancel and mark stall bookings paid for one event (work plan 4.4).
export default function AdminStallBookings() {
  const { id } = useParams()
  const { data, loading, error, reload } = useLoad(
    () => Promise.all([getEvent(id), getEventStallBookings(id)]),
    [id]
  )
  const [busyId, setBusyId] = useState(null)
  const [message, setMessage] = useState('')

  async function change(booking, changes, success, confirmText) {
    if (confirmText && !window.confirm(confirmText)) return
    setBusyId(booking.id)
    setMessage('')
    try {
      await updateStallBooking(booking.id, changes)
      setMessage(success + (isStallPreviewData() ? ' (Preview only: nothing was saved.)' : ''))
      reload()
    } catch (err) {
      setMessage('Could not update the booking: ' + err.message)
    }
    setBusyId(null)
  }

  if (loading && !data) return <p className="status-message">Loading stall bookings...</p>
  if (error) return <p className="status-message">Could not load stall bookings: {error.message}</p>

  const [event, bookings] = data
  if (!event) return <p className="status-message">That event doesn't exist. <Link to="/admin/events">Back to events</Link></p>

  const active = bookings.filter((b) => b.status !== 'cancelled')
  const confirmed = active.filter((b) => b.status === 'confirmed').length
  const paid = active.filter((b) => b.paid).length

  return (
    <section className="register-page">
      <div className="register-card admin-dashboard admin-events">
        <Link to="/admin/events" className="back-link">← All events</Link>
        <p className="eyebrow">STALL BOOKINGS</p>
        <h1>{event.title}</h1>
        <p>{formatEventDate(event)}{event.venue && ` · ${event.venue}`}</p>

        <dl className="account-details">
          <dt>Stalls taken</dt>
          <dd>
            {event.stall_capacity === null || event.stall_capacity === undefined
              ? `${active.length} (stall capacity not set, so vendors can't book yet)`
              : `${active.length} of ${event.stall_capacity}`}
          </dd>
          <dt>Confirmed</dt>
          <dd>{confirmed}</dd>
          <dt>Paid</dt>
          <dd>{paid}</dd>
          <dt>Stall price</dt>
          <dd>{formatPrice(event.stall_price)}</dd>
        </dl>

        <div className="admin-toolbar">
          <span className="account-panel-hint">Requests count towards the stall limit until they're cancelled.</span>
          <button type="button" className="text-button" onClick={reload}>Refresh</button>
        </div>

        {message && <p className="register-message">{message}</p>}

        {bookings.length === 0 ? (
          <p>No stall bookings yet.</p>
        ) : (
          <ul className="admin-event-list">
            {bookings.map((booking) => {
              const vendor = booking.vendor
              const name = vendor?.business_name || 'Unknown vendor'
              const email = vendor?.business_email ?? vendor?.email
              const busy = busyId !== null
              return (
                <li className="admin-event" key={booking.id}>
                  <span className={`status-badge ${BADGE_CLASS[booking.status]}`}>{BOOKING_STATUS_LABELS[booking.status]}</span>
                  {booking.status !== 'cancelled' && (
                    <span className={`status-badge ${booking.paid ? 'published' : 'draft'} paid-badge`}>
                      {booking.paid ? 'Paid' : 'Not paid'}
                    </span>
                  )}
                  <h2>{name}</h2>
                  <p>
                    {vendor?.contact_name && `${vendor.contact_name} · `}
                    {email ? <a href={`mailto:${email}`}>{email}</a> : 'No email on file'}
                  </p>
                  <p className="account-panel-hint">Requested {new Date(booking.created_at).toLocaleDateString()}</p>

                  <div className="event-actions">
                    {booking.status === 'requested' && (
                      <button type="button" disabled={busy} onClick={() => change(booking, { status: 'confirmed' }, `${name}'s stall confirmed.`)}>
                        {busyId === booking.id ? 'Saving...' : 'Confirm'}
                      </button>
                    )}
                    {booking.status !== 'cancelled' && (
                      <button
                        type="button"
                        className="secondary-action"
                        disabled={busy}
                        onClick={() => change(booking, { paid: !booking.paid }, `${name} marked as ${booking.paid ? 'not paid' : 'paid'}.`)}
                      >
                        {booking.paid ? 'Mark Not Paid' : 'Mark Paid'}
                      </button>
                    )}
                    {booking.status === 'cancelled' ? (
                      <button type="button" disabled={busy} onClick={() => change(booking, { status: 'requested' }, `${name}'s booking reopened as a request.`)}>
                        {busyId === booking.id ? 'Saving...' : 'Reopen as Request'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="danger-button"
                        disabled={busy}
                        onClick={() => change(
                          booking,
                          { status: 'cancelled' },
                          `${name}'s booking cancelled.`,
                          `Cancel ${name}'s stall booking?${booking.paid ? ' It is marked as paid, so arrange a refund separately.' : ''}`
                        )}
                      >
                        Cancel Booking
                      </button>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </section>
  )
}
