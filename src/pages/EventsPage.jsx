import EventList from '../EventList'
import { getUpcomingEvents } from '../events'
import useLoad from '../useLoad'

export default function EventsPage() {
  const { data: events, loading, error } = useLoad(() => getUpcomingEvents())

  return (
    <section className="events-section page-section">
      <div className="section-heading">
        <p className="eyebrow">WHAT'S HAPPENING</p>
        <h1>Our Events</h1>
        <p>Markets, family days and celebrations. There's something for everyone.</p>
      </div>

      <EventList
        events={events}
        loading={loading}
        error={error}
        emptyMessage="No upcoming events right now. Check back soon!"
      />
    </section>
  )
}
