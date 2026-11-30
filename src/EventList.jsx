import EventCard from './EventCard'

// Shared loading / error / empty / grid states for the homepage and /events.
export default function EventList({ events, loading, error, emptyMessage }) {
  if (loading) return <p className="status-message">Loading events...</p>
  if (error) return <p className="status-message">We couldn't load events right now. Please try again later.</p>
  if (!events?.length) return <p className="status-message">{emptyMessage}</p>

  return (
    <div className="event-grid">
      {events.map((event) => (
        <EventCard event={event} key={event.id} />
      ))}
    </div>
  )
}
