import { useState } from 'react'
import { Link } from 'react-router-dom'
import { formatEventDate, formatEventTime, getAllEvents, isPreviewData, setEventStatus } from './events'
import useLoad from './useLoad'

const STATUS_LABELS = { draft: 'Draft', published: 'Published', cancelled: 'Cancelled' }

export default function AdminEvents() {
  const { data: events, loading, error, reload } = useLoad(() => getAllEvents())
  const [busyId, setBusyId] = useState(null)
  const [message, setMessage] = useState('')

  async function changeStatus(event, status, confirmText) {
    if (confirmText && !window.confirm(confirmText)) return

    setBusyId(event.id)
    setMessage('')
    try {
      await setEventStatus(event.id, status)
      const done = { published: 'published', draft: 'moved back to drafts', cancelled: 'cancelled' }[status]
      setMessage(`"${event.title}" ${done}.${isPreviewData() ? ' (Preview only: nothing was saved.)' : ''}`)
      reload()
    } catch (err) {
      setMessage('Could not update the event: ' + err.message)
    }
    setBusyId(null)
  }

  return (
    <section className="register-page">
      <div className="register-card admin-dashboard admin-events">
        <p className="eyebrow">POP UP EVENTS</p>
        <h1>Manage Events</h1>
        <p>Create events, then publish them to show them on the website.</p>

        <div className="admin-toolbar">
          <Link to="/admin/events/new" className="primary-button">+ New Event</Link>
          <button type="button" className="text-button" onClick={reload}>Refresh</button>
        </div>

        {message && <p className="register-message">{message}</p>}

        {loading ? (
          <p>Loading events...</p>
        ) : error ? (
          <p className="register-message">Could not load events: {error.message}</p>
        ) : events.length === 0 ? (
          <p>No events yet. Create your first one!</p>
        ) : (
          <ul className="admin-event-list">
            {events.map((event) => {
              const time = formatEventTime(event)
              const busy = busyId !== null
              return (
                <li className="admin-event" key={event.id}>
                  <div className="admin-event-info">
                    <span className={`status-badge ${event.status}`}>{STATUS_LABELS[event.status]}</span>
                    <h2>{event.title}</h2>
                    <p>
                      {formatEventDate(event)}
                      {time && ` · ${time}`}
                      {event.venue && ` · ${event.venue}`}
                    </p>
                  </div>

                  <div className="event-actions">
                    <Link to={`/admin/events/${event.id}/edit`} className="outline-button">Edit</Link>
                    {event.stall_capacity !== null && event.stall_capacity !== undefined && (
                      <Link to={`/admin/events/${event.id}/stalls`} className="outline-button">Stall Bookings</Link>
                    )}

                    {event.status === 'draft' && (
                      <button type="button" disabled={busy} onClick={() => changeStatus(event, 'published')}>
                        {busyId === event.id ? 'Saving...' : 'Publish'}
                      </button>
                    )}
                    {event.status === 'published' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => changeStatus(event, 'draft', `Unpublish "${event.title}"? It will be hidden from the website.`)}
                      >
                        {busyId === event.id ? 'Saving...' : 'Unpublish'}
                      </button>
                    )}
                    {event.status === 'cancelled' ? (
                      <button type="button" disabled={busy} onClick={() => changeStatus(event, 'draft')}>
                        {busyId === event.id ? 'Saving...' : 'Reopen as Draft'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="danger-button"
                        disabled={busy}
                        onClick={() => changeStatus(event, 'cancelled', `Cancel "${event.title}"? Visitors will see a cancellation notice.`)}
                      >
                        Cancel Event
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
