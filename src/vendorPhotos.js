// Vendor product photos (work plan Phase 4.1). Screens only use these functions.
// Files go in the private `vendor-photos` bucket under {vendor_id}/..., with one `vendor_photos` row each
// (supabase/migrations/20261201000000_vendor_photos_and_stalls.sql). Photos are shown through signed URLs.
// In dev, without Supabase or with ?preview=, it uses in-memory sample photos (changes last until reload).

import { supabase } from './supabase'
import { shouldUseMockData } from './devPreview'
import { validateImage } from './events'
import { createMockVendorPhotos } from './mockVendorData'

// Keep in step with the vendor_photos_limit trigger in the migration.
export const MAX_PHOTOS = 12
const SIGNED_URL_SECONDS = 60 * 60
const BUCKET = 'vendor-photos'
const EXTENSIONS = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }

let mockPhotos = null

function usingMock() {
  // Keep the DEV check inline and create sample data only in here: that is what lets production builds drop it.
  if (!import.meta.env.DEV || !shouldUseMockData()) return false
  mockPhotos ??= createMockVendorPhotos()
  return true
}

function requireSupabase() {
  if (!supabase) throw new Error('Supabase is not configured.')
}

// A vendor's photos, oldest first, each with a temporary `url` for display.
export async function listVendorPhotos(vendorId) {
  if (!vendorId) return []
  if (usingMock()) return mockPhotos.filter((p) => p.vendor_id === vendorId)
  requireSupabase()

  const { data: rows, error } = await supabase
    .from('vendor_photos')
    .select('*')
    .eq('vendor_id', vendorId)
    .order('created_at', { ascending: true })
  if (error) throw error
  if (rows.length === 0) return []

  const { data: signed, error: signError } = await supabase.storage
    .from(BUCKET)
    .createSignedUrls(rows.map((row) => row.storage_path), SIGNED_URL_SECONDS)
  if (signError) throw signError

  const urlByPath = Object.fromEntries(signed.map((item) => [item.path, item.signedUrl]))
  return rows.map((row) => ({ ...row, url: urlByPath[row.storage_path] ?? null }))
}

// Upload one photo into the vendor's own folder and record it. Returns the new photo.
export async function uploadVendorPhoto(vendorId, file, caption = '') {
  const problem = validateImage(file)
  if (problem) throw new Error(`${file.name}: ${problem}`)
  const cleanCaption = caption.trim().slice(0, 200) || null

  if (usingMock()) {
    if (mockPhotos.filter((p) => p.vendor_id === vendorId).length >= MAX_PHOTOS) {
      throw new Error(`You can upload up to ${MAX_PHOTOS} photos. Delete one to add another.`)
    }
    const id = `mock-photo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
    const photo = {
      id,
      vendor_id: vendorId,
      storage_path: `${vendorId}/${id}.${EXTENSIONS[file.type]}`,
      caption: cleanCaption,
      created_at: new Date().toISOString(),
      url: URL.createObjectURL(file),
    }
    mockPhotos.push(photo)
    return photo
  }
  requireSupabase()

  const path = `${vendorId}/${crypto.randomUUID()}.${EXTENSIONS[file.type]}`
  const { error: uploadError } = await supabase.storage
    .from(BUCKET)
    .upload(path, file, { contentType: file.type })
  if (uploadError) throw uploadError

  const { data, error } = await supabase
    .from('vendor_photos')
    .insert({ vendor_id: vendorId, storage_path: path, caption: cleanCaption })
    .select()
    .single()
  if (error) {
    // Don't leave an orphaned file behind (e.g. the photo limit was hit).
    await supabase.storage.from(BUCKET).remove([path])
    throw error
  }
  return data
}

export async function deleteVendorPhoto(photo) {
  if (usingMock()) {
    mockPhotos = mockPhotos.filter((p) => p.id !== photo.id)
    return
  }
  requireSupabase()

  const { error } = await supabase.from('vendor_photos').delete().eq('id', photo.id)
  if (error) throw error

  // The row is gone, so the photo no longer shows anywhere; a leftover file is only wasted space.
  const { error: removeError } = await supabase.storage.from(BUCKET).remove([photo.storage_path])
  if (removeError) console.warn('Photo row deleted but the file could not be removed:', removeError)
}
