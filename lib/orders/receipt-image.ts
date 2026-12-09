// Gets a receipt photo ready to send: small enough to upload, and a long receipt cut into
// overlapping strips so the small print stays readable (one tall image gets shrunk too far).

const MAX_WIDTH = 1000
const STRIP = 1400
const OVERLAP = 150
const ONE_PIECE = 1600
export const MAX_STRIPS = 8

export interface Strip {
  /** Top of the strip in the scaled image */
  top: number
  height: number
}

/** How big to draw the photo, and where to cut it. Pure, so it's tested. */
export function planStrips(width: number, height: number): { scale: number; width: number; height: number; strips: Strip[] } {
  let scale = Math.min(1, MAX_WIDTH / width)
  // A very long receipt: narrower strips rather than more than MAX_STRIPS of them
  const stripsFor = (h: number) => (h <= ONE_PIECE ? 1 : Math.ceil((h - OVERLAP) / (STRIP - OVERLAP)))
  while (stripsFor(Math.round(height * scale)) > MAX_STRIPS) scale *= 0.9
  const w = Math.round(width * scale)
  const h = Math.round(height * scale)
  if (h <= ONE_PIECE) return { scale, width: w, height: h, strips: [{ top: 0, height: h }] }
  const strips: Strip[] = []
  for (let top = 0; ; top += STRIP - OVERLAP) {
    if (top + STRIP >= h) {
      strips.push({ top: Math.max(0, h - STRIP), height: Math.min(STRIP, h) })
      break
    }
    strips.push({ top, height: STRIP })
  }
  return { scale, width: w, height: h, strips }
}

/** Browser only: a photo becomes one or more JPEGs; a PDF goes as it is */
export async function prepareReceipt(file: File): Promise<Blob[]> {
  if (file.type === "application/pdf") return [file]
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" })
  } catch {
    throw new Error("Couldn't open that picture. Try a JPEG or PNG, or a screenshot of it.")
  }
  const plan = planStrips(bitmap.width, bitmap.height)
  const blobs: Blob[] = []
  for (const s of plan.strips) {
    const canvas = document.createElement("canvas")
    canvas.width = plan.width
    canvas.height = s.height
    const ctx = canvas.getContext("2d")
    if (!ctx) throw new Error("Couldn't prepare the picture")
    ctx.fillStyle = "#fff"
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    // Source rectangle in the original photo's pixels
    ctx.drawImage(bitmap, 0, s.top / plan.scale, bitmap.width, s.height / plan.scale, 0, 0, plan.width, s.height)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85))
    if (!blob) throw new Error("Couldn't prepare the picture")
    blobs.push(blob)
  }
  bitmap.close()
  return blobs
}
