import { useEffect, useRef, useState } from 'react'
import { formatEventDate, getAllEvents, isUpcoming } from './events'
import { formatTicketCode, isTicketPreviewData, normalizeTicketCode, redeemTicket } from './tickets'
import useLoad from './useLoad'

const READER_ID = 'ticket-scanner'
const VALID_RESULT_MS = 2500       // a valid result clears itself; problems wait for a tap
const IGNORE_SAME_CODE_MS = 4000   // after a result, ignore the same QR still held in front of the camera

const timeFormat = new Intl.DateTimeFormat('en-ZA', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Johannesburg' })
const dateTimeFormat = new Intl.DateTimeFormat('en-ZA', {
  day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Johannesburg',
})

function usedAtText(usedAt) {
  if (!usedAt) return 'Scanned before.'
  const date = new Date(usedAt)
  const sameDay = date.toDateString() === new Date().toDateString()
  return `Scanned at ${sameDay ? timeFormat.format(date) : dateTimeFormat.format(date)}.`
}

// redeem_ticket() result -> what the full-screen result shows.
function describe(r) {
  switch (r.result) {
    case 'valid':
      return { kind: 'valid', icon: '✓', title: 'Valid ticket', detail: 'Let them in.' }
    case 'already_used':
      return { kind: 'warning', icon: '!', title: 'Already used', detail: usedAtText(r.used_at) }
    case 'wrong_event':
      return { kind: 'error', icon: '✕', title: 'Wrong event', detail: `This ticket is for ${r.event_title ?? 'another event'}.` }
    case 'void':
      return { kind: 'error', icon: '✕', title: 'Ticket void', detail: 'It was refunded or cancelled.' }
    default:
      return { kind: 'error', icon: '✕', title: 'Not a valid ticket', detail: 'No ticket has this code.' }
  }
}

// Camera QR reader. html5-qrcode is loaded only when the camera is turned on, to keep it out of the main bundle.
// Starts and stops are chained so React's dev double-mount can't start two cameras at once.
function useQrScanner(enabled, onScan, onError) {
  const lifecycle = useRef(Promise.resolve())
  const handlers = useRef({ onScan, onError })
  handlers.current = { onScan, onError }

  useEffect(() => {
    if (!enabled) return undefined
    let active = true
    let scanner = null

    lifecycle.current = lifecycle.current
      .then(async () => {
        if (!active) return
        const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import('html5-qrcode')
        if (!active) return
        scanner = new Html5Qrcode(READER_ID, { formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE], verbose: false })
        await scanner.start(
          { facingMode: 'environment' },
          {
            fps: 10,
            qrbox: (width, height) => {
              const side = Math.max(Math.floor(Math.min(width, height) * 0.7), 120)
              return { width: side, height: side }
            },
          },
          (text) => handlers.current.onScan(text),
          () => {} // called for every frame without a QR code
        )
      })
      .catch((error) => {
        if (active) handlers.current.onError(error)
      })

    return () => {
      active = false
      lifecycle.current = lifecycle.current
        .then(async () => {
          if (scanner?.isScanning) await scanner.stop()
          scanner?.clear()
        })
        .catch((error) => console.warn('Stopping the camera failed:', error))
    }
  }, [enabled])
}

function cameraErrorText(error) {
  const text = String(error?.message ?? error)
  if (/NotAllowed|Permission/i.test(text)) return 'Camera access was blocked. Allow the camera for this site in your browser settings, then try again.'
  if (/NotFound|Requested device not found/i.test(text)) return 'No camera was found on this device. Type the ticket code in below instead.'
  if (!window.isSecureContext) return 'The camera only works over HTTPS. Use the live site, or type the ticket code in below.'
  return `Could not start the camera: ${text}`
}

// /scan: admins check tickets in at the gate (work plan Phase 6).
export default function AdminScan() {
  const { data: allEvents, loading, error } = useLoad(() => getAllEvents())
  const [eventId, setEventId] = useState('')
  const [cameraOn, setCameraOn] = useState(false)
  const [cameraError, setCameraError] = useState('')
  const [manualCode, setManualCode] = useState('')
  const [checking, setChecking] = useState(false)
  const [result, setResult] = useState(null)
  const [checkedIn, setCheckedIn] = useState(0)

  const eventIdRef = useRef(eventId)
  eventIdRef.current = eventId
  const busyRef = useRef(false)
  const recentRef = useRef({ code: null, until: 0 })

  // Published events, soonest first. Default to the next one that hasn't finished.
  const events = (allEvents ?? [])
    .filter((e) => e.status === 'published')
    .sort((a, b) => new Date(a.start_at) - new Date(b.start_at))

  useEffect(() => {
    if (eventId || events.length === 0) return
    setEventId((events.find((e) => isUpcoming(e)) ?? events[events.length - 1]).id)
  }, [allEvents]) // eslint-disable-line react-hooks/exhaustive-deps

  async function check(rawCode, { fromCamera = false } = {}) {
    const code = normalizeTicketCode(rawCode)
    if (busyRef.current || !code || !eventIdRef.current) return
    if (fromCamera && code === recentRef.current.code && Date.now() < recentRef.current.until) return

    busyRef.current = true
    setChecking(true)
    let shown
    try {
      const response = await redeemTicket(code, eventIdRef.current)
      shown = { ...describe(response), code }
      if (response.result === 'valid') setCheckedIn((n) => n + 1)
    } catch (err) {
      shown = { kind: 'error', icon: '✕', title: 'Could not check ticket', detail: err.message, code }
    }
    navigator.vibrate?.(shown.kind === 'valid' ? 120 : [120, 80, 120])
    recentRef.current = { code, until: Date.now() + IGNORE_SAME_CODE_MS }
    setChecking(false)
    setResult(shown)
  }

  function dismiss() {
    if (result) recentRef.current = { code: result.code, until: Date.now() + IGNORE_SAME_CODE_MS }
    setResult(null)
    busyRef.current = false
  }

  useEffect(() => {
    if (result?.kind !== 'valid') return undefined
    const timer = setTimeout(dismiss, VALID_RESULT_MS)
    return () => clearTimeout(timer)
  }, [result]) // eslint-disable-line react-hooks/exhaustive-deps

  useQrScanner(cameraOn && Boolean(eventId), (text) => check(text, { fromCamera: true }), (err) => {
    console.error('Camera error:', err)
    setCameraError(cameraErrorText(err))
    setCameraOn(false)
  })

  function handleManualSubmit(e) {
    e.preventDefault()
    check(manualCode)
    setManualCode('')
  }

  const selectedEvent = events.find((e) => e.id === eventId)

  return (
    <section className="register-page">
      <div className="register-card admin-dashboard scan-page">
        <p className="eyebrow">GATE CHECK-IN</p>
        <h1>Scan Tickets</h1>

        {loading ? (
          <p>Loading events...</p>
        ) : error ? (
          <p className="register-message">Could not load events: {error.message}</p>
        ) : events.length === 0 ? (
          <p>There are no published events to scan tickets for.</p>
        ) : (
          <>
            <label htmlFor="scan-event">Event</label>
            <select id="scan-event" value={eventId} onChange={(e) => setEventId(e.target.value)}>
              {events.map((event) => (
                <option key={event.id} value={event.id}>
                  {event.title} · {formatEventDate(event)}
                </option>
              ))}
            </select>
            {selectedEvent && checkedIn > 0 && (
              <p className="account-panel-hint">{checkedIn} checked in on this device so far.</p>
            )}

            <div className={cameraOn ? 'scan-camera on' : 'scan-camera'}>
              <div id={READER_ID} className="scan-reader" />
              {!cameraOn && (
                <p className="account-panel-hint">Point the camera at a ticket's QR code. Each ticket can only be used once.</p>
              )}
            </div>

            <div className="event-actions">
              {cameraOn ? (
                <button type="button" className="secondary-action" onClick={() => setCameraOn(false)}>Stop Camera</button>
              ) : (
                <button type="button" onClick={() => { setCameraError(''); setCameraOn(true) }}>Start Camera</button>
              )}
            </div>
            {cameraError && <p className="register-message">{cameraError}</p>}

            <form className="scan-manual" onSubmit={handleManualSubmit}>
              <label htmlFor="scan-code">Or type the code</label>
              <div className="scan-manual-row">
                <input
                  id="scan-code"
                  value={manualCode}
                  onChange={(e) => setManualCode(e.target.value)}
                  placeholder="e.g. 7KQM-4TXR-9WHC"
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck="false"
                />
                <button type="submit" disabled={checking || !normalizeTicketCode(manualCode)}>
                  {checking ? 'Checking...' : 'Check'}
                </button>
              </div>
            </form>

            {import.meta.env.DEV && isTicketPreviewData() && (
              <p className="account-panel-hint">
                Preview codes for The Treasure Patch Market: TREA-SURE-2345 (valid once), USED-TKET-2345,
                KDSD-AYXX-2345 (wrong event), CANC-LLED-2345 (void). Nothing is saved.
              </p>
            )}
          </>
        )}
      </div>

      {result && (
        <button type="button" className={`scan-result ${result.kind}`} onClick={dismiss} autoFocus>
          <span className="scan-result-icon" aria-hidden="true">{result.icon}</span>
          <span className="scan-result-title" role="status">{result.title}</span>
          <span className="scan-result-detail">{result.detail}</span>
          <span className="scan-result-code">{formatTicketCode(result.code)}</span>
          <span className="scan-result-hint">
            {result.kind === 'valid' ? 'Ready for the next ticket...' : 'Tap to scan the next ticket'}
          </span>
        </button>
      )}
    </section>
  )
}
