import jsQR from 'jsqr'
import { flyerQrCode } from './flyer'

/** Paints a QR code's modules black on white, with a quiet zone, `scale` pixels per module, as RGBA pixels. */
function paint(modules: boolean[][], scale = 4, quietZone = 4) {
  const side = (modules.length + quietZone * 2) * scale
  const pixels = new Uint8ClampedArray(side * side * 4).fill(255)
  modules.forEach((row, y) => row.forEach((isDark, x) => {
    if (!isDark) return
    for (let dy = 0; dy < scale; dy++) {
      for (let dx = 0; dx < scale; dx++) {
        const offset = (((y + quietZone) * scale + dy) * side + (x + quietZone) * scale + dx) * 4
        pixels[offset] = pixels[offset + 1] = pixels[offset + 2] = 0
      }
    }
  }))
  return { pixels, side }
}

describe('flyerQrCode', () => {
  it('encodes the Event Link, so scanning the Flyer opens the Event in the app', () => {
    const { pixels, side } = paint(flyerQrCode('6f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10'))
    expect(jsQR(pixels, side, side)?.data).toBe('partiful-clone://e/6f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10')
  })
})
