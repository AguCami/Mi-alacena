// Lectura de texto de fotos 100% en el dispositivo (Tesseract), sin costo ni servicios pagos.
import type { Worker } from 'tesseract.js'

export interface OcrLine {
  text: string
  /** alto de la letra en px: lo más grande suele ser el nombre / la marca */
  size: number
  confidence: number
  /** posición (para unir palabras grandes que el OCR separa en renglones distintos) */
  x?: number
  y?: number
}

let workerPromise: Promise<Worker> | null = null

function getWorker(): Promise<Worker> {
  if (!workerPromise) {
    workerPromise = import('tesseract.js').then(({ createWorker }) => createWorker(['spa', 'eng']))
    workerPromise.catch(() => (workerPromise = null))
  }
  return workerPromise
}

/** Arranca a bajar el motor de lectura antes de que haga falta. */
export function warmUpOcr() {
  getWorker().catch(() => {})
}

export async function readLines(image: Blob): Promise<OcrLine[]> {
  const worker = await getWorker()
  const { data } = await worker.recognize(image, {}, { blocks: true, text: true })
  const out: OcrLine[] = []
  for (const b of data.blocks ?? []) {
    for (const p of b.paragraphs) {
      for (const l of p.lines) {
        out.push({
          text: l.text.trim(),
          size: l.bbox.y1 - l.bbox.y0,
          confidence: l.confidence,
          x: l.bbox.x0,
          y: (l.bbox.y0 + l.bbox.y1) / 2,
        })
      }
    }
  }
  if (!out.length && data.text) {
    data.text.split('\n').forEach((t) => out.push({ text: t.trim(), size: 0, confidence: 60 }))
  }
  return mergeSameRow(out)
}

/** Une textos que están en la misma fila y con letra de tamaño parecido ("DONA" + "ROSA"). */
export function mergeSameRow(lines: OcrLine[]): OcrLine[] {
  const rest = [...lines]
  const out: OcrLine[] = []
  while (rest.length) {
    const first = rest.shift()!
    const row = [first]
    if (first.y !== undefined && first.size > 0) {
      for (let i = rest.length - 1; i >= 0; i--) {
        const o = rest[i]
        if (o.y === undefined || o.size <= 0) continue
        const similar = Math.abs(o.y - first.y) < first.size * 0.5 && Math.max(o.size, first.size) / Math.min(o.size, first.size) < 1.4
        if (similar) row.push(...rest.splice(i, 1))
      }
    }
    row.sort((a, b) => (a.x ?? 0) - (b.x ?? 0))
    out.push({
      text: row.map((r) => r.text).join(' '),
      size: Math.max(...row.map((r) => r.size)),
      confidence: Math.min(...row.map((r) => r.confidence)),
      x: row[0].x,
      y: first.y,
    })
  }
  return mergeStacked(out)
}

/** Une renglones apilados con la misma letra (marca en dos renglones: "DOÑA" / "ROSA"). */
function mergeStacked(lines: OcrLine[]): OcrLine[] {
  const sorted = [...lines].sort((a, b) => (a.y ?? 0) - (b.y ?? 0))
  const out: OcrLine[] = []
  for (const l of sorted) {
    const prev = out.at(-1)
    if (
      prev &&
      prev.y !== undefined &&
      l.y !== undefined &&
      prev.size > 0 &&
      l.size > 0 &&
      Math.max(prev.size, l.size) / Math.min(prev.size, l.size) < 1.15 &&
      l.y - prev.y < Math.max(prev.size, l.size) * 1.9 &&
      prev.text.split(' ').length + l.text.split(' ').length <= 4
    ) {
      out[out.length - 1] = { ...prev, text: `${prev.text} ${l.text}`, y: l.y, confidence: Math.min(prev.confidence, l.confidence) }
    } else out.push(l)
  }
  return out
}

// ---------- foto del frente → sugerencias ----------

const QTY_RE = /(\d+(?:[.,]\d+)?)\s?(kg|kgs|g|gr|grs|gramos|ml|cc|cm3|l|lt|lts|litros?)\b\.?/i

function cleanLine(t: string): string {
  return t
    .replace(/[|_~^`´¨"“”«»<>{}[\]\\]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[^\p{L}\d]+|[^\p{L}\d%)]+$/gu, '')
    .trim()
}

/** ¿Parece texto real y no basura del OCR? */
function looksLikeWords(t: string): boolean {
  const letters = (t.match(/\p{L}/gu) ?? []).length
  if (letters < 3) return false
  if (letters / t.replace(/\s/g, '').length < 0.6) return false
  // al menos una palabra de 3+ letras con vocal
  return t.split(' ').some((w) => w.length >= 3 && /[aeiouáéíóú]/i.test(w))
}

export function titleCase(t: string): string {
  if (t !== t.toUpperCase()) return t
  return t.toLowerCase().replace(/(^|\s)(\p{L})/gu, (_m, sp, c) => sp + c.toUpperCase())
}

export interface FrontSuggestions {
  /** textos detectados, de letra más grande a más chica */
  chips: string[]
  name: string | null
  /** en los paquetes la marca suele ser lo más grande */
  brand: string | null
  quantity: string | null
  category: string | null
}

export function suggestFromFront(lines: OcrLine[]): FrontSuggestions {
  const all = lines.map((l) => l.text).join(' ')
  const qm = QTY_RE.exec(all)
  const quantity = qm ? `${qm[1].replace(',', '.')} ${normUnit(qm[2])}` : null

  const seen = new Set<string>()
  const chips = lines
    .filter((l) => l.confidence >= 45)
    .map((l) => ({ ...l, text: cleanLine(l.text) }))
    .filter((l) => looksLikeWords(l.text) && l.text.length <= 40)
    .sort((a, b) => b.size - a.size)
    .map((l) => titleCase(l.text))
    .filter((t) => {
      const k = t.toLowerCase()
      if (seen.has(k)) return false
      seen.add(k)
      return true
    })
    .slice(0, 10)

  return {
    chips,
    brand: chips.length >= 2 ? chips[0] : null,
    name: chips.length >= 2 ? chips[1] : (chips[0] ?? null),
    quantity,
    category: guessCategory(all),
  }
}

function normUnit(u: string): string {
  const x = u.toLowerCase()
  if (x.startsWith('kg')) return 'kg'
  if (x.startsWith('g')) return 'g'
  if (x === 'ml' || x === 'cc' || x === 'cm3') return 'ml'
  return 'L'
}

const CATEGORY_WORDS: [string, RegExp][] = [
  ['Lácteos', /\b(leche|yogur|yoghurt|queso|manteca|crema de leche|dulce de leche|ricota|lácteo)/i],
  ['Enlatados', /\b(at[uú]n|arvejas|choclo|duraznos en|tomates? (perita|triturado)|en lata|caballa|sardinas|lentejas)/i],
  ['Bebidas', /\b(gaseosa|agua mineral|jugo|cerveza|vino|soda|bebida|cola|t[oó]nica)/i],
  ['Snacks', /\b(galletitas?|papas fritas|snack|chocolate|alfajor|cereal|turr[oó]n|caramelos)/i],
  ['Condimentos', /\b(sal fina|pimienta|or[eé]gano|mayonesa|ketchup|mostaza|vinagre|aceite|caldo|condimento|piment[oó]n)/i],
  ['Limpieza', /\b(detergente|lavandina|limpiador|desinfectante|suavizante|jab[oó]n en polvo|lavavajillas|multiuso)/i],
  ['Higiene', /\b(shampoo|champ[uú]|acondicionador|jab[oó]n de tocador|pasta dental|desodorante|papel higi[eé]nico)/i],
  ['Panificados', /\b(pan lactal|pan de|tostadas|bizcochos|grisines|prepizza)/i],
  ['Congelados', /\b(congelad|hamburguesas|patitas|helado|vegetales congelados)/i],
  ['Almacén', /\b(arroz|fideos|harina|az[uú]car|yerba|caf[eé]|t[eé]\b|polenta|pur[eé]|lentejas|garbanzos|mermelada|salsa)/i],
]

export function guessCategory(text: string): string | null {
  for (const [cat, re] of CATEGORY_WORDS) if (re.test(text)) return cat
  return null
}

// ---------- foto de la fecha → vencimiento ----------

const MONTHS: Record<string, number> = {
  ene: 1, jan: 1, feb: 2, mar: 3, abr: 4, apr: 4, may: 5, jun: 6, jul: 7,
  ago: 8, aug: 8, sep: 9, set: 9, oct: 10, nov: 11, dic: 12, dec: 12,
}

function pad(n: number) {
  return String(n).padStart(2, '0')
}
function fullYear(y: number) {
  return y < 100 ? 2000 + y : y
}
function lastDay(y: number, m: number) {
  return new Date(Date.UTC(y, m, 0)).getUTCDate()
}
function valid(y: number, m: number, d: number) {
  return y >= 2000 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= lastDay(y, m)
}

interface Found {
  date: string
  index: number
}

/** Busca fechas en el texto leído. Prefiere la que sigue a "VTO / VENCE / EXP / CONSUMIR"; si no, la más lejana. */
export function parseExpiry(raw: string): string | null {
  // errores típicos del OCR en números
  const text = raw
    .replace(/[Oo](?=\d)|(?<=\d)[Oo]/g, '0')
    .replace(/(?<=\d)[Il|](?=\d)/g, '1')
    .replace(/\s*([/.\-])\s*/g, '$1')
  const found: Found[] = []
  const push = (y: number, m: number, d: number, index: number) => {
    y = fullYear(y)
    if (valid(y, m, d)) found.push({ date: `${y}-${pad(m)}-${pad(d)}`, index })
  }
  let m: RegExpExecArray | null

  // 31/12/2027 · 31.12.27 · 31-12-27
  const dmy = /\b(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2}|\d{4})\b/g
  while ((m = dmy.exec(text))) push(+m[3], +m[2], +m[1], m.index)

  // 31 DIC 2027 · 31DIC27 · 31/DIC/27
  const dMonY = /\b(\d{1,2})[\s/.\-]?([a-záé]{3})[a-záé]*[\s/.\-]?(\d{2}|\d{4})\b/gi
  while ((m = dMonY.exec(text))) {
    const mon = MONTHS[m[2].toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')]
    if (mon) push(+m[3], mon, +m[1], m.index)
  }

  // DIC 2027 · 12/2027 (sin día → último día del mes)
  const monY = /\b([a-záé]{3})[a-záé]*[\s/.\-]?(\d{4})\b/gi
  while ((m = monY.exec(text))) {
    const mon = MONTHS[m[1].toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')]
    if (mon) push(+m[2], mon, lastDay(+m[2], mon), m.index)
  }
  const my = /(?<![\d/.\-])(\d{1,2})[/.\-](\d{4})\b/g
  while ((m = my.exec(text))) push(+m[2], +m[1], lastDay(+m[2], +m[1]), m.index)

  // 2027-12-31
  const ymd = /\b(20\d{2})[/.\-](\d{1,2})[/.\-](\d{1,2})\b/g
  while ((m = ymd.exec(text))) push(+m[1], +m[2], +m[3], m.index)

  if (!found.length) return null
  const kw = /(vto|venc|vence|exp|consumir|cons\.? pref|best before|bb)/gi
  const kwPositions: number[] = []
  while ((m = kw.exec(text))) kwPositions.push(m.index)
  for (const k of kwPositions) {
    const after = found.filter((f) => f.index >= k && f.index - k < 40).sort((a, b) => a.index - b.index)[0]
    if (after) return after.date
  }
  return found.map((f) => f.date).sort().at(-1)!
}
