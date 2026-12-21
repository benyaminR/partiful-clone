import { eventLink } from '@partiful-clone/shared'
import QRCode from 'qrcode'

/** The modules of the QR code on an Event's Flyer, row by row (`true` is dark): it encodes the Event Link. */
export function flyerQrCode(eventId: string): boolean[][] {
  const { modules } = QRCode.create(eventLink(eventId), { errorCorrectionLevel: 'M' })
  return Array.from({ length: modules.size }, (_, y) =>
    Array.from({ length: modules.size }, (_, x) => modules.get(y, x) === 1))
}
