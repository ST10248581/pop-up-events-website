import { useState } from 'react'
import { deleteVendorPhoto, listVendorPhotos, MAX_PHOTOS, uploadVendorPhoto } from './vendorPhotos'
import { validateImage } from './events'
import useLoad from './useLoad'

// Product photo gallery for one vendor (work plan 4.1 / 4.2).
// editable: the vendor's own view, with upload and delete. Otherwise read-only (admin review).
export default function VendorPhotoGallery({ vendorId, editable = false }) {
  const { data: photos, loading, error, reload } = useLoad(() => listVendorPhotos(vendorId), [vendorId])
  const [progress, setProgress] = useState('')
  const [message, setMessage] = useState('')
  const [deletingId, setDeletingId] = useState(null)

  const busy = Boolean(progress) || deletingId !== null
  const slotsLeft = MAX_PHOTOS - (photos?.length ?? 0)

  async function handleFiles(event) {
    const input = event.target
    const chosen = [...input.files]
    input.value = ''
    if (chosen.length === 0) return

    const problems = []
    const valid = chosen.filter((file) => {
      const problem = validateImage(file)
      if (problem) problems.push(`${file.name}: ${problem}`)
      return !problem
    })
    const toUpload = valid.slice(0, Math.max(slotsLeft, 0))
    if (valid.length > toUpload.length) {
      problems.push(`Only ${MAX_PHOTOS} photos are allowed, so ${valid.length - toUpload.length} were skipped.`)
    }

    let uploaded = 0
    setMessage('')
    for (const [index, file] of toUpload.entries()) {
      setProgress(`Uploading ${index + 1} of ${toUpload.length}...`)
      try {
        await uploadVendorPhoto(vendorId, file)
        uploaded += 1
      } catch (err) {
        problems.push(err.message)
      }
    }
    setProgress('')

    const summary = uploaded ? `${uploaded} photo${uploaded === 1 ? '' : 's'} uploaded.` : ''
    setMessage([summary, ...problems].filter(Boolean).join(' '))
    if (uploaded) reload()
  }

  async function handleDelete(photo) {
    if (!window.confirm('Delete this photo?')) return
    setDeletingId(photo.id)
    setMessage('')
    try {
      await deleteVendorPhoto(photo)
      reload()
    } catch (err) {
      setMessage('Could not delete the photo: ' + err.message)
    }
    setDeletingId(null)
  }

  if (loading && !photos) return <p className="account-panel-hint">Loading photos...</p>
  if (error) return <p className="register-message">Could not load photos: {error.message}</p>

  return (
    <div className="vendor-photos">
      {photos.length === 0 ? (
        <p className="account-panel-hint">
          {editable ? 'No photos yet. Add a few of your best products.' : 'No product photos uploaded.'}
        </p>
      ) : (
        <ul className="photo-grid">
          {photos.map((photo) => (
            <li key={photo.id}>
              {photo.url ? (
                <img src={photo.url} alt={photo.caption || 'Product photo'} loading="lazy" />
              ) : (
                <div className="photo-missing">Photo unavailable</div>
              )}
              {photo.caption && <p>{photo.caption}</p>}
              {editable && (
                <button
                  type="button"
                  className="text-button photo-delete"
                  disabled={busy}
                  onClick={() => handleDelete(photo)}
                >
                  {deletingId === photo.id ? 'Deleting...' : 'Delete'}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {editable && (
        <div className="photo-upload">
          <label className={`outline-button${busy || slotsLeft <= 0 ? ' disabled' : ''}`}>
            {progress || '+ Add Photos'}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              disabled={busy || slotsLeft <= 0}
              onChange={handleFiles}
            />
          </label>
          <p className="account-panel-hint">
            JPG, PNG or WebP, up to 5 MB each. {photos.length} of {MAX_PHOTOS} used.
          </p>
        </div>
      )}

      {message && <p className="register-message">{message}</p>}
    </div>
  )
}
