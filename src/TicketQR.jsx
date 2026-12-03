import { useEffect, useState } from 'react'
import QRCode from 'qrcode'

// A ticket's QR code. It encodes only the ticket code, which the /scan page reads.
export default function TicketQR({ code, label, size = 220 }) {
  const [src, setSrc] = useState(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let current = true
    setFailed(false)
    QRCode.toDataURL(code, { width: size, margin: 1, errorCorrectionLevel: 'M', color: { dark: '#0F4D4A' } })
      .then((url) => current && setSrc(url))
      .catch((error) => {
        console.error('QR code failed:', error)
        if (current) setFailed(true)
      })
    return () => {
      current = false
    }
  }, [code, size])

  if (failed) return <p className="account-panel-hint">QR code unavailable: show the code below instead.</p>
  if (!src) return <div className="ticket-qr placeholder" style={{ width: size, height: size }} aria-hidden="true" />
  return <img className="ticket-qr" src={src} width={size} height={size} alt={label} />
}
