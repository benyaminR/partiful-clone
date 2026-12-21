// Draws the bundled Poster library: original geometric artwork made for this app, one PNG per
// Poster in packages/shared/src/covers.ts. Run `node scripts/generate-posters.mjs` from apps/mobile
// after adding a Poster; the PNGs are committed, so the app never needs this at runtime.
import { mkdirSync, writeFileSync } from 'node:fs'
import { deflateSync } from 'node:zlib'

const WIDTH = 480
const HEIGHT = 600
/** Samples per pixel along each axis, to smooth the edges of shapes. */
const SUPERSAMPLING = 2

const hex = (color) => [1, 3, 5].map((start) => parseInt(color.slice(start, start + 2), 16))
const mix = (from, to, amount) => from.map((channel, index) => channel + (to[index] - channel) * amount)
const fract = (value) => value - Math.floor(value)

/** A seeded pseudo-random sequence, so every run draws the same Posters. */
function random(seed) {
  let state = seed
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296
    return state / 4294967296
  }
}

const seedOf = (text) => [...text].reduce((sum, character) => (sum * 31 + character.charCodeAt(0)) % 4294967296, 7)

// Each pattern takes the Poster's palette, its seed and a repeat count, and gives a shader: (u, v) in [0, 1] → RGB.
const patterns = {
  gradient: ([top, bottom]) => (_u, v) => mix(top, bottom, v),
  stripes: ([background, stripe], _seed, count = 9) => (u, v) => (Math.floor((u + v * 0.8) * count) % 2 === 0 ? background : stripe),
  dots: ([background, dot, top]) => (u, v) => {
    const cellU = fract(u * 6 + (Math.floor(v * 7.5) % 2) * 0.5) - 0.5
    const cellV = fract(v * 7.5) - 0.5
    return Math.hypot(cellU, cellV) < 0.22 ? dot : mix(top ?? background, background, v)
  },
  rings: (palette) => (u, v) => palette[Math.floor(Math.hypot(u - 0.5, (v - 0.55) * 1.25) * 14) % palette.length],
  sunburst: ([ray, gap, sun]) => (u, v) => {
    if (Math.hypot(u - 0.5, (v - 0.62) * 1.25) < 0.16) return sun
    const angle = Math.atan2(v - 0.62, u - 0.5)
    return Math.floor((angle / Math.PI) * 12 + 12) % 2 === 0 ? ray : gap
  },
  waves: (palette) => (u, v) => palette[Math.max(0, Math.floor((v + 0.04 * Math.sin(u * Math.PI * 4)) * 8)) % palette.length],
  checker: ([light, dark], _seed, size = 8) => (u, v) => ((Math.floor(u * size) + Math.floor(v * size * 1.25)) % 2 === 0 ? light : dark),
  confetti: ([background, ...colors], seed) => {
    const next = random(seed)
    const pieces = Array.from({ length: 140 }, () => ({
      u: next(), v: next(), angle: next() * Math.PI, length: 0.025 + next() * 0.03, color: colors[Math.floor(next() * colors.length)],
    }))
    return (u, v) => {
      for (const piece of pieces) {
        const du = u - piece.u
        const dv = (v - piece.v) * 1.25
        const along = du * Math.cos(piece.angle) + dv * Math.sin(piece.angle)
        const across = -du * Math.sin(piece.angle) + dv * Math.cos(piece.angle)
        if (Math.abs(along) < piece.length && Math.abs(across) < 0.008) return piece.color
      }
      return background
    }
  },
  balloons: ([background, ...colors], seed) => {
    const next = random(seed)
    const balloons = Array.from({ length: 9 }, (_, index) => ({
      u: 0.1 + (index % 3) * 0.4 * (0.8 + next() * 0.4), v: 0.15 + Math.floor(index / 3) * 0.28 + next() * 0.06,
      radius: 0.09 + next() * 0.04, color: colors[index % colors.length],
    }))
    return (u, v) => {
      for (const balloon of balloons) {
        const du = u - balloon.u
        const dv = (v - balloon.v) * 1.25
        if (Math.hypot(du, dv * 0.85) < balloon.radius) return mix(balloon.color, [255, 255, 255], Math.max(0, 0.35 - Math.hypot(du + 0.03, dv + 0.04) * 4))
        if (dv > 0 && dv < 0.3 && Math.abs(du - Math.sin(dv * 20) * 0.01) < 0.003) return mix(background, [0, 0, 0], 0.35)
      }
      return background
    }
  },
  sparkle: ([top, bottom, star], seed) => {
    const next = random(seed)
    const stars = Array.from({ length: 40 }, () => ({ u: next(), v: next(), size: 0.01 + next() * 0.03 }))
    return (u, v) => {
      for (const { u: su, v: sv, size } of stars) {
        const du = Math.abs(u - su)
        const dv = Math.abs(v - sv) * 1.25
        if (Math.sqrt(du) + Math.sqrt(dv) < Math.sqrt(size)) return star
      }
      return mix(top, bottom, v)
    }
  },
  mountains: ([sky, far, near, snow]) => (u, v) => {
    const farRidge = 0.45 + 0.12 * Math.abs(Math.sin(u * 5.3 + 1)) - 0.06 * Math.sin(u * 13)
    const nearRidge = 0.62 + 0.1 * Math.abs(Math.sin(u * 3.1 + 2.4)) - 0.04 * Math.sin(u * 17)
    if (v > nearRidge) return near
    if (v > farRidge) return v < farRidge + 0.035 ? snow : far
    return mix(sky, [255, 255, 255], v * 0.6)
  },
  sunset: ([sky, horizon, sun, water]) => (u, v) => {
    if (v > 0.66) return Math.floor((v - 0.66) * 60) % 3 === 0 && Math.abs(u - 0.5) < 0.2 - (v - 0.66) * 0.3 ? sun : water
    if (Math.hypot(u - 0.5, (v - 0.62) * 1.25) < 0.2) return Math.floor(v * 40) % 4 === 0 && v > 0.5 ? horizon : sun
    return mix(sky, horizon, v / 0.66)
  },
  leaves: ([background, ...colors], seed) => {
    const next = random(seed)
    const leaves = Array.from({ length: 34 }, () => ({ u: next(), v: next(), angle: next() * Math.PI, size: 0.05 + next() * 0.04, color: colors[Math.floor(next() * colors.length)] }))
    return (u, v) => {
      for (const leaf of leaves) {
        const du = u - leaf.u
        const dv = (v - leaf.v) * 1.25
        const along = du * Math.cos(leaf.angle) + dv * Math.sin(leaf.angle)
        const across = -du * Math.sin(leaf.angle) + dv * Math.cos(leaf.angle)
        if ((along / leaf.size) ** 2 + (across / (leaf.size * 0.45)) ** 2 < 1) return Math.abs(across) < 0.003 ? background : leaf.color
      }
      return background
    }
  },
  neonGrid: ([top, bottom, line, sun]) => (u, v) => {
    if (v > 0.58) {
      const depth = (v - 0.58) / 0.42
      const row = fract(Math.log(depth + 0.05) * 3.5)
      const column = fract((u - 0.5) / (depth + 0.05) * 1.2)
      return row < 0.08 || column < 0.04 || column > 0.96 ? line : bottom
    }
    if (Math.hypot(u - 0.5, (v - 0.5) * 1.25) < 0.24 && Math.floor(v * 50) % 3 !== 0) return mix(sun, line, (0.58 - v) * 1.5)
    return mix(top, bottom, v)
  },
  table: ([cloth, plate, rim, background]) => (u, v) => {
    if (v < 0.18 || v > 0.82) return background
    for (let column = 0; column < 3; column += 1) {
      for (const row of [0.34, 0.66]) {
        const distance = Math.hypot(u - (0.2 + column * 0.3), (v - row) * 1.25)
        if (distance < 0.09) return plate
        if (distance < 0.11) return rim
      }
    }
    return cloth
  },
  dice: ([background, face, pip], seed) => {
    const next = random(seed)
    const dice = Array.from({ length: 6 }, (_, index) => ({ u: 0.22 + (index % 2) * 0.56, v: 0.18 + Math.floor(index / 2) * 0.32, pips: 1 + Math.floor(next() * 6) }))
    const pipSpots = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] }
    return (u, v) => {
      for (const die of dice) {
        const du = u - die.u
        const dv = (v - die.v) * 1.25
        if (Math.abs(du) < 0.14 && Math.abs(dv) < 0.14) {
          return pipSpots[die.pips].some(([x, y]) => Math.hypot(du - x * 0.07, dv - y * 0.07) < 0.025) ? pip : face
        }
      }
      return background
    }
  },
  disco: ([background, tile, shine]) => (u, v) => {
    const du = u - 0.5
    const dv = (v - 0.45) * 1.25
    const distance = Math.hypot(du, dv)
    if (distance < 0.3) {
      const tileU = fract(Math.asin(du / 0.3) * 4)
      const tileV = fract(Math.asin(Math.max(-1, Math.min(1, dv / 0.3))) * 4)
      if (tileU < 0.08 || tileV < 0.08) return background
      return mix(tile, shine, Math.max(0, 1 - Math.hypot(du + 0.1, dv + 0.1) * 4))
    }
    const angle = Math.atan2(dv, du)
    return Math.floor((angle / Math.PI) * 10 + 10) % 2 === 0 ? mix(background, shine, 0.12 * (1 - distance)) : background
  },
  arches: (palette) => (u, v) => {
    const distance = Math.hypot(u - 0.5, Math.max(0, 0.95 - v) * 1.25)
    return v > 0.95 ? palette[0] : palette[Math.min(palette.length - 1, Math.floor(distance * 9)) % palette.length]
  },
}

/** Each Poster's pattern and palette. Ids match packages/shared/src/covers.ts. */
const designs = {
  'birthday-balloons': ['balloons', ['#fff4d6', '#ff5d73', '#3a86ff', '#ffbe0b', '#8338ec']],
  'birthday-confetti': ['confetti', ['#1d1a3a', '#ff4fa3', '#ffd23f', '#3bceac', '#ee6352']],
  'birthday-candles': ['stripes', ['#ffd6e0', '#ff8fab']],
  'birthday-sprinkles': ['confetti', ['#ffeef8', '#ff6fb5', '#6ad4ff', '#ffd93d', '#7ae582']],
  'birthday-streamers': ['waves', ['#ff5d8f', '#ffd166', '#06d6a0', '#118ab2', '#ef476f']],
  'birthday-pastel': ['dots', ['#e0d4ff', '#ffffff', '#ffd9ec']],
  'thanksgiving-harvest': ['sunburst', ['#e76f51', '#f4a261', '#ffe8a3']],
  'thanksgiving-leaves': ['leaves', ['#fff1dc', '#c8553d', '#f28f3b', '#8c4f2b', '#e0a458']],
  'thanksgiving-table': ['table', ['#9c3d1f', '#fff8ec', '#e9c46a', '#3d2817']],
  'thanksgiving-pumpkin': ['rings', ['#ff8c42', '#ffb26b', '#d9622b', '#ffd3a1']],
  'thanksgiving-friendsgiving': ['checker', ['#f2d0a4', '#b5651d'], 6],
  'holiday-snowfall': ['sparkle', ['#0b2545', '#13315c', '#ffffff']],
  'holiday-ornaments': ['balloons', ['#0f5132', '#e63946', '#f1c40f', '#ffffff', '#a8dadc']],
  'holiday-pine': ['mountains', ['#cfe8ef', '#2d6a4f', '#1b4332', '#ffffff']],
  'holiday-tinsel': ['confetti', ['#7f0d1d', '#ffd700', '#c0c0c0', '#ffffff']],
  'holiday-new-year': ['sparkle', ['#050816', '#2b1a52', '#ffd86b']],
  'holiday-candy-stripe': ['stripes', ['#ffffff', '#d62828'], 12],
  'dinner-candlelight': ['rings', ['#2b1d0e', '#3d2a14', '#f6bd60', '#3d2a14']],
  'dinner-checkered': ['checker', ['#ffffff', '#d64045'], 10],
  'dinner-citrus': ['dots', ['#fff3b0', '#ff9f1c', '#ffe66d']],
  'dinner-wine': ['gradient', ['#4a0e2e', '#a4133c']],
  'game-night-dice': ['dice', ['#264653', '#ffffff', '#e63946']],
  'game-night-cards': ['checker', ['#1b5e20', '#2e7d32'], 5],
  'game-night-arcade': ['neonGrid', ['#12002f', '#2a0a5e', '#ff2ec4', '#ffd319']],
  'game-night-trivia': ['dots', ['#3a0ca3', '#f72585', '#4361ee']],
  'game-night-chess': ['checker', ['#f0d9b5', '#3b2f2f'], 8],
  'outdoors-sunset': ['sunset', ['#3d1e6d', '#ff7b54', '#ffd56b', '#1f4e79']],
  'outdoors-picnic': ['checker', ['#ffffff', '#4a90e2'], 9],
  'outdoors-beach': ['waves', ['#ffe8b6', '#7fd1e8', '#38a3d1', '#1b6ca8', '#ffe8b6']],
  'outdoors-campfire': ['sunburst', ['#1a0f0a', '#2e1a10', '#ff7b00']],
  'outdoors-mountains': ['mountains', ['#a9d6e5', '#61a5c2', '#2c7da0', '#ffffff']],
  'nightlife-disco': ['disco', ['#14001f', '#b8b8d1', '#ffffff']],
  'nightlife-neon': ['neonGrid', ['#000814', '#001d3d', '#00f5d4', '#f15bb5']],
  'nightlife-karaoke': ['arches', ['#240046', '#ff006e', '#3c096c', '#fb5607', '#5a189a', '#ffbe0b']],
  'nightlife-dance-floor': ['checker', ['#ff006e', '#3a0ca3'], 7],
  'celebration-champagne': ['sparkle', ['#f7e7ce', '#d4af37', '#ffffff']],
  'celebration-wedding': ['arches', ['#fdfcf7', '#f2e9e4', '#e8dcd2', '#f2e9e4', '#c9ada7']],
  'celebration-baby-shower': ['dots', ['#d7f1ff', '#ffffff', '#fde2ff']],
  'celebration-graduation': ['stripes', ['#1d3557', '#e9c46a'], 6],
  'celebration-housewarming': ['sunburst', ['#f6e7cb', '#e8c39e', '#e76f51']],
}

/** One PNG chunk: its length, type, data and CRC. */
function chunk(type, data) {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const typeAndData = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(typeAndData))
  return Buffer.concat([length, typeAndData, crc])
}

const CRC_TABLE = Array.from({ length: 256 }, (_, index) => {
  let value = index
  for (let bit = 0; bit < 8; bit += 1) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1
  return value >>> 0
})

function crc32(bytes) {
  let crc = 0xffffffff
  for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

/** Renders `shade` into an RGB PNG, each row filtered with `Up` or none, whichever compresses better. */
function renderPng(shade) {
  const rows = []
  let previous = Buffer.alloc(WIDTH * 3)
  for (let y = 0; y < HEIGHT; y += 1) {
    const row = Buffer.alloc(WIDTH * 3)
    for (let x = 0; x < WIDTH; x += 1) {
      const sum = [0, 0, 0]
      for (let sy = 0; sy < SUPERSAMPLING; sy += 1) {
        for (let sx = 0; sx < SUPERSAMPLING; sx += 1) {
          const color = shade((x + (sx + 0.5) / SUPERSAMPLING) / WIDTH, (y + (sy + 0.5) / SUPERSAMPLING) / HEIGHT)
          for (let channel = 0; channel < 3; channel += 1) sum[channel] += color[channel]
        }
      }
      for (let channel = 0; channel < 3; channel += 1) row[x * 3 + channel] = Math.round(sum[channel] / SUPERSAMPLING ** 2)
    }
    const up = Buffer.from(row.map((byte, index) => (byte - previous[index]) & 0xff))
    rows.push(up.reduce((total, byte) => total + Math.min(byte, 256 - byte), 0) < row.reduce((total, byte) => total + byte, 0)
      ? Buffer.concat([Buffer.from([2]), up])
      : Buffer.concat([Buffer.from([0]), row]))
    previous = row
  }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(WIDTH, 0)
  header.writeUInt32BE(HEIGHT, 4)
  header.set([8, 2, 0, 0, 0], 8)
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(Buffer.concat(rows), { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

const directory = new URL('../assets/posters/', import.meta.url)
mkdirSync(directory, { recursive: true })
for (const [id, [pattern, palette, option]] of Object.entries(designs)) {
  const colors = palette.map(hex)
  const shade = patterns[pattern](colors, seedOf(id), option)
  writeFileSync(new URL(`${id}.png`, directory), renderPng(shade))
  console.log(`drew ${id}`)
}
