// Dev-only sample events, used by events.js when Supabase isn't connected (or with ?preview=).
// Same shape as the `events` table in supabase/migrations/20261130000000_events.sql.
// Only called behind an import.meta.env.DEV check, so it's stripped from production builds.

function daysFromNow(days, hour) {
  const date = new Date()
  date.setDate(date.getDate() + days)
  date.setHours(hour, 0, 0, 0)
  return date.toISOString()
}

export function createMockEvents() {
  const base = {
    image_url: null,
    created_at: daysFromNow(-30, 9),
    updated_at: daysFromNow(-30, 9),
  }

  return [
    {
      ...base,
      id: 'mock-treasure-patch',
      title: 'The Treasure Patch Market',
      category: 'Family Market',
      description:
        'Discover unique stalls, wonderful finds and fun activities for the whole family.\n\nHandmade crafts, local food, live music and a kids corner. Bring a picnic blanket!',
      venue: 'Durban Botanic Gardens',
      start_at: daysFromNow(12, 9),
      end_at: daysFromNow(12, 15),
      ticket_price: 30,
      ticket_capacity: 500,
      stall_price: 350,
      stall_capacity: 40,
      status: 'published',
    },
    {
      ...base,
      id: 'mock-kids-day',
      title: 'Kids Fun Day',
      category: 'Children',
      description: 'Creative activities, competitions and memorable experiences for little ones.',
      venue: 'Umhlanga Village Green',
      start_at: daysFromNow(26, 10),
      end_at: daysFromNow(26, 14),
      ticket_price: 0,
      ticket_capacity: 300,
      stall_price: 250,
      stall_capacity: 20,
      status: 'published',
    },
    {
      ...base,
      id: 'mock-festive-night',
      title: 'Festive Night Market',
      category: 'Social',
      description: 'Bringing people together through exciting and unforgettable evenings under the lights.',
      venue: 'Ballito Lifestyle Centre',
      start_at: daysFromNow(40, 17),
      end_at: daysFromNow(40, 22),
      ticket_price: 50,
      ticket_capacity: 800,
      stall_price: 450,
      stall_capacity: 60,
      status: 'published',
    },
    {
      ...base,
      id: 'mock-autumn-draft',
      title: 'Autumn Craft Fair (draft)',
      category: 'Family Market',
      description: 'Still being planned. Only admins can see this one.',
      venue: null,
      start_at: daysFromNow(90, 9),
      end_at: null,
      ticket_price: null,
      ticket_capacity: null,
      stall_price: null,
      stall_capacity: null,
      status: 'draft',
    },
    {
      ...base,
      id: 'mock-rained-out',
      title: 'Beachfront Picnic (cancelled)',
      category: 'Social',
      description: 'Cancelled due to the weather forecast.',
      venue: 'North Beach',
      start_at: daysFromNow(5, 11),
      end_at: daysFromNow(5, 16),
      ticket_price: 20,
      ticket_capacity: 200,
      stall_price: null,
      stall_capacity: null,
      status: 'cancelled',
    },
  ]
}
