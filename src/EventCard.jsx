import { Link } from 'react-router-dom'
import { formatEventDate, formatEventTime } from './events'

export default function EventCard({ event }) {
  const time = formatEventTime(event)

  return (
    <article className={event.image_url ? 'event-card has-image' : 'event-card'}>
      {event.image_url && (
        <img className="event-card-image" src={event.image_url} alt="" loading="lazy" />
      )}
      <div className="event-card-body">
        {event.category && <span className="event-category">{event.category}</span>}
        <h3>{event.title}</h3>
        <p className="event-date">
          {formatEventDate(event)}
          {time && <span className="event-time"> · {time}</span>}
        </p>
        {event.venue && <p className="event-venue">{event.venue}</p>}
        {event.description && <p className="event-summary">{event.description}</p>}
        <Link to={`/events/${event.id}`}>Find Out More →</Link>
      </div>
    </article>
  )
}
