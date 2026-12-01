// Approved vendor's business profile (the `vendor_profiles` table). Screens only use these functions.
// TODO(Phase 1.6): this table isn't in the exported schema yet; check its columns (it uses
// email / phone / description, unlike the business_* names on applications).
// In dev, without Supabase or with ?preview=, it uses a sample profile (changes last until reload).

import { supabase } from './supabase'
import { shouldUseMockData } from './devPreview'
import { createMockVendorProfile } from './mockVendorData'

const EDITABLE_FIELDS = ['business_name', 'contact_name', 'email', 'phone', 'description']

let mockProfile = null

function usingMock() {
  // Keep the DEV check inline and create sample data only in here: that is what lets production builds drop it.
  return import.meta.env.DEV && shouldUseMockData()
}

export function isProfilePreviewData() {
  return usingMock()
}

// Returns the profile, or null if the vendor doesn't have one.
export async function getVendorProfile(userId) {
  if (usingMock()) {
    mockProfile ??= createMockVendorProfile(userId)
    return mockProfile
  }
  if (!supabase) throw new Error('Supabase is not configured.')

  const { data, error } = await supabase.from('vendor_profiles').select('*').eq('user_id', userId).maybeSingle()
  if (error) throw error
  return data
}

export async function saveVendorProfile(userId, profile) {
  const values = Object.fromEntries(EDITABLE_FIELDS.map((key) => [key, profile[key] ?? null]))

  if (usingMock()) {
    mockProfile = { ...mockProfile, ...values }
    return mockProfile
  }
  if (!supabase) throw new Error('Supabase is not configured.')

  const { error } = await supabase.from('vendor_profiles').update(values).eq('user_id', userId)
  if (error) throw error
}
