import { Link, useParams } from 'react-router-dom'
import { formatEventDate, formatEventTime, formatPrice, getEvent } from '../events'
import useLoad from '../useLoad'
import NotFound from './NotFound'

export default function EventDetail() {
  const { id } = useParams()
  const { data: event, loading, error } = useLoad(() => getEvent(id), [id])

  if (loading) return <p className="status-message">Loading event...</p>
  if (error) return <p className="status-message">We couldn't load this event right now. Please try again later.</p>
  if (!event) return <NotFound message="We couldn't find that event." />

  const cancelled = event.status === 'cancelled'
  const time = formatEventTime(event)

  return (
    <section className="register-page">
      <article className="register-card event-detail">
        <Link to="/events" className="back-link">← All events</Link>

        {event.image_url && <img className="event-detail-image" src={event.image_url} alt="" />}

        {cancelled && (
          <p className="event-notice cancelled">This event has been cancelled.</p>
        )}
        {event.status === 'draft' && (
          <p className="event-notice draft">Draft: only admins can see this page.</p>
        )}

        {event.category && <span className="event-category">{event.category}</span>}
        <h1>{event.title}</h1>

        <dl className="account-details">
          <dt>Date</dt>
          <dd>{formatEventDate(event)}</dd>
          {time && (
            <>
              <dt>Time</dt>
              <dd>{time}</dd>
            </>
          )}
          <dt>Venue</dt>
          <dd>{event.venue || 'To be announced'}</dd>
          <dt>Tickets</dt>
          <dd>{formatPrice(event.ticket_price)}</dd>
          {event.stall_price !== null && event.stall_price !== undefined && (
            <>
              <dt>Vendor stalls</dt>
              <dd>{formatPrice(event.stall_price)}</dd>
            </>
          )}
        </dl>

        {event.description && <p className="event-description">{event.description}</p>}

        <div className="event-detail-actions">
          {/* Ticket checkout arrives in work plan Phase 5 */}
          <button type="button" className="primary-button" disabled>
            {cancelled ? 'Event Cancelled' : 'Buy Tickets (coming soon)'}
          </button>
          <a
            href={`mailto:popupeventsdbn@gmail.com?subject=${encodeURIComponent('Enquiry: ' + event.title)}`}
            className="outline-button"
          >
            Ask a Question
          </a>
        </div>

        {!cancelled && event.stall_price !== null && event.stall_price !== undefined && (
          <p className="account-panel-hint event-vendor-hint">
            Want a stall? Approved vendors can <Link to="/vendor/stalls">book one here</Link>. New to Pop Up Events?{' '}
            <Link to="/register">Apply as a vendor</Link>.
          </p>
        )}
      </article>
    </section>
  )
}
