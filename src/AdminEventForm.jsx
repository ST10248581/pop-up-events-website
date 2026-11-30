import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { getEvent, isPreviewData, saveEvent, uploadEventImage, validateImage } from './events'
import useLoad from './useLoad'

const EMPTY_FORM = {
  title: '',
  category: '',
  description: '',
  venue: '',
  start_at: '',
  end_at: '',
  image_url: '',
  ticket_price: '',
  ticket_capacity: '',
  stall_price: '',
  stall_capacity: '',
}

// <input type="datetime-local"> works in the browser's local time without a zone suffix.
function toLocalInput(iso) {
  if (!iso) return ''
  const date = new Date(iso)
  const pad = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function fromLocalInput(value) {
  return value ? new Date(value).toISOString() : null
}

function toForm(event) {
  const form = { ...EMPTY_FORM }
  for (const key of Object.keys(EMPTY_FORM)) {
    form[key] = event[key] === null || event[key] === undefined ? '' : String(event[key])
  }
  form.start_at = toLocalInput(event.start_at)
  form.end_at = toLocalInput(event.end_at)
  return form
}

const textOrNull = (value) => value.trim() || null
const numberOrNull = (value) => (value === '' ? null : Number(value))

function validate(form) {
  if (!form.title.trim()) return 'Please enter a title.'
  if (!form.start_at) return 'Please choose a start date and time.'
  if (form.end_at && new Date(form.end_at) < new Date(form.start_at)) return 'The end time must be after the start time.'

  const numbers = {
    'Ticket price': form.ticket_price,
    'Ticket capacity': form.ticket_capacity,
    'Stall price': form.stall_price,
    'Stall capacity': form.stall_capacity,
  }
  for (const [label, value] of Object.entries(numbers)) {
    if (value !== '' && (Number.isNaN(Number(value)) || Number(value) < 0)) return `${label} must be 0 or more.`
  }
  for (const label of ['Ticket capacity', 'Stall capacity']) {
    if (numbers[label] !== '' && !Number.isInteger(Number(numbers[label]))) return `${label} must be a whole number.`
  }
  return null
}

export default function AdminEventForm() {
  const { id } = useParams()
  const isNew = !id
  const navigate = useNavigate()

  const { data: existing, loading, error } = useLoad(() => (isNew ? Promise.resolve(null) : getEvent(id)), [id])
  const [form, setForm] = useState(EMPTY_FORM)
  const [imageFile, setImageFile] = useState(null)
  const [imagePreview, setImagePreview] = useState('')
  const [message, setMessage] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (existing) setForm(toForm(existing))
  }, [existing])

  // Free the object URL for the picked file when it changes or the page closes.
  useEffect(() => {
    if (!imageFile) {
      setImagePreview('')
      return
    }
    const url = URL.createObjectURL(imageFile)
    setImagePreview(url)
    return () => URL.revokeObjectURL(url)
  }, [imageFile])

  function update(field) {
    return (e) => setForm({ ...form, [field]: e.target.value })
  }

  function pickImage(e) {
    const file = e.target.files?.[0]
    if (!file) return
    const problem = validateImage(file)
    if (problem) {
      setMessage(problem)
      e.target.value = ''
      return
    }
    setMessage('')
    setImageFile(file)
  }

  function removeImage() {
    setImageFile(null)
    setForm({ ...form, image_url: '' })
  }

  async function handleSubmit(e, publish = false) {
    e.preventDefault()
    const problem = validate(form)
    if (problem) {
      setMessage(problem)
      return
    }

    setSaving(true)
    setMessage('')
    try {
      const image_url = imageFile ? await uploadEventImage(imageFile) : textOrNull(form.image_url)
      const fields = {
        title: form.title.trim(),
        category: textOrNull(form.category),
        description: textOrNull(form.description),
        venue: textOrNull(form.venue),
        start_at: fromLocalInput(form.start_at),
        end_at: fromLocalInput(form.end_at),
        image_url,
        ticket_price: numberOrNull(form.ticket_price),
        ticket_capacity: numberOrNull(form.ticket_capacity),
        stall_price: numberOrNull(form.stall_price),
        stall_capacity: numberOrNull(form.stall_capacity),
      }
      if (publish) fields.status = 'published'

      await saveEvent(id, fields)
      navigate('/admin/events')
    } catch (err) {
      setMessage('Could not save the event: ' + err.message)
      setSaving(false)
    }
  }

  if (loading) return <p className="status-message">Loading event...</p>
  if (error) return <p className="status-message">Could not load the event: {error.message}</p>
  if (!isNew && !existing) return <p className="status-message">That event doesn't exist. <Link to="/admin/events">Back to events</Link></p>

  const shownImage = imagePreview || form.image_url
  const canPublish = isNew || existing?.status === 'draft'

  return (
    <section className="register-page">
      <div className="register-card admin-dashboard event-form">
        <Link to="/admin/events" className="back-link">← All events</Link>
        <p className="eyebrow">{isNew ? 'NEW EVENT' : `EDITING · ${existing.status.toUpperCase()}`}</p>
        <h1>{isNew ? 'Create an Event' : form.title || 'Edit Event'}</h1>
        {isPreviewData() && (
          <p className="account-panel-hint">Preview mode: changes last until you reload the page.</p>
        )}

        <form onSubmit={handleSubmit} noValidate>
          <label htmlFor="title">Title *</label>
          <input id="title" value={form.title} onChange={update('title')} required />

          <label htmlFor="category">Category</label>
          <input id="category" value={form.category} onChange={update('category')} placeholder="e.g. Family Market" />

          <label htmlFor="description">Description</label>
          <textarea id="description" rows="5" value={form.description} onChange={update('description')} />

          <label htmlFor="venue">Venue</label>
          <input id="venue" value={form.venue} onChange={update('venue')} />

          <div className="form-row">
            <div>
              <label htmlFor="start_at">Starts *</label>
              <input id="start_at" type="datetime-local" value={form.start_at} onChange={update('start_at')} required />
            </div>
            <div>
              <label htmlFor="end_at">Ends</label>
              <input id="end_at" type="datetime-local" value={form.end_at} min={form.start_at} onChange={update('end_at')} />
            </div>
          </div>

          <label htmlFor="image">Image</label>
          {shownImage && (
            <div className="event-form-image">
              <img src={shownImage} alt="Event preview" />
              <button type="button" className="text-button" onClick={removeImage}>Remove image</button>
            </div>
          )}
          <input id="image" type="file" accept="image/jpeg,image/png,image/webp" onChange={pickImage} />
          <p className="account-panel-hint">JPG, PNG or WebP, up to 5 MB.</p>

          <fieldset>
            <legend>Tickets</legend>
            <div className="form-row">
              <div>
                <label htmlFor="ticket_price">Price (R)</label>
                <input id="ticket_price" type="number" min="0" step="0.01" inputMode="decimal" value={form.ticket_price} onChange={update('ticket_price')} placeholder="0 for free" />
              </div>
              <div>
                <label htmlFor="ticket_capacity">Capacity</label>
                <input id="ticket_capacity" type="number" min="0" step="1" inputMode="numeric" value={form.ticket_capacity} onChange={update('ticket_capacity')} />
              </div>
            </div>
          </fieldset>

          <fieldset>
            <legend>Vendor stalls</legend>
            <div className="form-row">
              <div>
                <label htmlFor="stall_price">Price (R)</label>
                <input id="stall_price" type="number" min="0" step="0.01" inputMode="decimal" value={form.stall_price} onChange={update('stall_price')} placeholder="Leave empty if no stalls" />
              </div>
              <div>
                <label htmlFor="stall_capacity">Number of stalls</label>
                <input id="stall_capacity" type="number" min="0" step="1" inputMode="numeric" value={form.stall_capacity} onChange={update('stall_capacity')} />
              </div>
            </div>
          </fieldset>

          {message && <p className="register-message">{message}</p>}

          <div className="event-actions">
            <button type="submit" disabled={saving}>
              {saving ? 'Saving...' : isNew ? 'Save as Draft' : 'Save Changes'}
            </button>
            {canPublish && (
              <button type="button" className="secondary-action" disabled={saving} onClick={(e) => handleSubmit(e, true)}>
                Save & Publish
              </button>
            )}
          </div>
        </form>
      </div>
    </section>
  )
}
