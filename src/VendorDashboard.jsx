import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { getVendorProfile, isProfilePreviewData, saveVendorProfile } from './vendorProfile'
import VendorPhotoGallery from './VendorPhotoGallery'
import useLoad from './useLoad'

export default function VendorDashboard({ user }) {
  const { data: loaded, loading, error } = useLoad(() => getVendorProfile(user.id), [user.id])
  const [profile, setProfile] = useState(null)
  const [message, setMessage] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (loaded) setProfile(loaded)
  }, [loaded])

  const update = (field) => (e) => setProfile({ ...profile, [field]: e.target.value })

  async function handleSave(e) {
    e.preventDefault()
    setSaving(true)
    setMessage('')
    try {
      await saveVendorProfile(user.id, profile)
      setMessage(`Your business profile has been updated.${isProfilePreviewData() ? ' (Preview only: nothing was saved.)' : ''}`)
    } catch (err) {
      setMessage('Could not save changes: ' + err.message)
    }
    setSaving(false)
  }

  if (loading) return <p className="status-message">Loading your business profile...</p>

  return (
    <section className="register-page vendor-page">
      <div className="register-card vendor-dashboard">
        <p className="eyebrow">POP UP EVENTS</p>
        <h1>Welcome to your Vendor Dashboard</h1>

        {error || !profile ? (
          <p>{error ? 'Could not load your business profile: ' + error.message : 'Your vendor profile could not be found.'}</p>
        ) : (
          <>
            <p>Manage your business details below.</p>

            <form onSubmit={handleSave}>
              <label htmlFor="business_name">Business name</label>
              <input id="business_name" value={profile.business_name || ''} onChange={update('business_name')} required />

              <label htmlFor="contact_name">Contact person</label>
              <input id="contact_name" value={profile.contact_name || ''} onChange={update('contact_name')} />

              <label htmlFor="email">Business email</label>
              <input id="email" type="email" value={profile.email || ''} onChange={update('email')} />

              <label htmlFor="phone">Business phone</label>
              <input id="phone" value={profile.phone || ''} onChange={update('phone')} />

              <label htmlFor="description">Business description</label>
              <textarea id="description" value={profile.description || ''} onChange={update('description')} rows="4" />

              <button type="submit" disabled={saving}>{saving ? 'Saving...' : 'Save Business Profile'}</button>
            </form>

            {message && <p className="register-message">{message}</p>}
          </>
        )}
      </div>

      <div className="register-card vendor-dashboard">
        <h2 className="card-heading">Book a stall</h2>
        <p>See upcoming markets with stalls available and keep track of your bookings.</p>
        <Link to="/vendor/stalls" className="primary-button">View Stalls & Bookings</Link>
      </div>

      <div className="register-card vendor-dashboard">
        <h2 className="card-heading">Product photos</h2>
        <p>Show customers and our team what you sell.</p>
        <VendorPhotoGallery vendorId={user.id} editable />
      </div>
    </section>
  )
}
