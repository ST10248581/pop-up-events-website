
import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import { getDevPreview } from './devPreview'
import VendorPhotoGallery from './VendorPhotoGallery'

// Signup stores the vendor's details as business_email / business_phone / business_description.
// TODO(Phase 1.6): once the schema is exported, confirm the table uses these names and drop the
// fallbacks to the old email / phone / description names.
function applicationDetails(application) {
  return {
    email: application.business_email ?? application.email,
    phone: application.business_phone ?? application.phone,
    description: application.business_description ?? application.description,
  }
}

export default function AdminDashboard() {
  const [applications, setApplications] = useState([])
  const [loading, setLoading] = useState(true)
  const [message, setMessage] = useState('')
  const [notes, setNotes] = useState({})
  const [reviewing, setReviewing] = useState(null)

  async function loadApplications() {
    setLoading(true)
    setMessage('')

    const preview = getDevPreview()
    if (preview) {
      setApplications(preview.applications ?? [])
      setLoading(false)
      return
    }

    const { data, error } = await supabase
      .from('vendor_onboarding_applications')
      .select('*')
      .eq('status', 'pending_review')
      .order('created_at', { ascending: true })

    if (error) {
      setMessage('Could not load applications: ' + error.message)
    } else {
      setApplications(data || [])
    }

    setLoading(false)
  }

  async function reviewApplication(id, decision) {
    setReviewing(id)
    setMessage('')

    if (getDevPreview()) {
      setApplications((current) => current.filter((application) => application.id !== id))
      setMessage(`Preview only: application ${decision}. Nothing was saved.`)
      setReviewing(null)
      return
    }

    const { error } = await supabase.rpc('review_vendor_application', {
      application_id: id,
      decision,
      notes: notes[id] || null,
    })

    if (error) {
      setMessage('Review failed: ' + error.message)
    } else {
      setMessage(
        decision === 'approved'
          ? 'Vendor application approved.'
          : 'Vendor application declined.'
      )
      await loadApplications()
    }

    setReviewing(null)
  }

  useEffect(() => {
    loadApplications()
  }, [])

  return (
    <section className="register-page">
      <div className="register-card admin-dashboard">
        <p className="eyebrow">POP UP EVENTS</p>
        <h1>Vendor Applications</h1>
        <p>Review and manage prospective vendors.</p>

        <button type="button" onClick={loadApplications}>
          Refresh Applications
        </button>

        {message && (
          <p className="register-message">{message}</p>
        )}

        {loading ? (
          <p>Loading applications...</p>
        ) : applications.length === 0 ? (
          <p>There are currently no pending vendor applications.</p>
        ) : (
          applications.map((application) => {
            const details = applicationDetails(application)
            return (
            <div className="vendor-application" key={application.id}>
              <hr />

              <h2>{application.business_name}</h2>

              <p><strong>Contact:</strong> {application.contact_name}</p>
              <p><strong>Email:</strong> {details.email || 'Not provided'}</p>
              <p><strong>Phone:</strong> {details.phone || 'Not provided'}</p>

              <p>
                <strong>Business description:</strong><br />
                {details.description || 'Not provided'}
              </p>

              <p>
                <strong>Applied:</strong>{' '}
                {new Date(application.created_at).toLocaleDateString()}
              </p>

              <div className="account-panel">
                <h2>Product photos</h2>
                {application.user_id ? (
                  <VendorPhotoGallery vendorId={application.user_id} />
                ) : (
                  <p className="account-panel-hint">Photos can't be shown: this application isn't linked to a user account.</p>
                )}
              </div>

              <label>Notes for the vendor</label>
              <textarea
                rows="3"
                value={notes[application.id] || ''}
                onChange={(e) =>
                  setNotes({
                    ...notes,
                    [application.id]: e.target.value,
                  })
                }
                placeholder="Optional. The vendor will see this on their application status page."
              />

              <div className="admin-actions">
                <button
                  type="button"
                  disabled={reviewing !== null}
                  onClick={() =>
                    reviewApplication(application.id, 'approved')
                  }
                >
                  {reviewing === application.id
                    ? 'Processing...'
                    : 'Approve Vendor'}
                </button>

                <button
                  type="button"
                  disabled={reviewing !== null}
                  onClick={() =>
                    reviewApplication(application.id, 'declined')
                  }
                >
                  Decline
                </button>
              </div>
            </div>
            )
          })
        )}
      </div>
    </section>
  )
}
