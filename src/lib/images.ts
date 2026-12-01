// Photo compression, done on the phone or computer before anything is
// uploaded. Every photo is resized, converted to WebP and squeezed under a
// size budget, so storage fills slowly and pages load fast.

type Target = {
  /** longest side in pixels */
  maxSide: number;
  /** the file will not be larger than this */
  maxBytes: number;
};

export const PHOTO_LARGE: Target = { maxSide: 1440, maxBytes: 250 * 1024 }; // product page
export const PHOTO_SMALL: Target = { maxSide: 480, maxBytes: 40 * 1024 }; // lists and cards
export const PHOTO_CHAT: Target = { maxSide: 1280, maxBytes: 200 * 1024 };
export const PHOTO_LOGO: Target = { maxSide: 512, maxBytes: 60 * 1024 };
export const PHOTO_BANNER: Target = { maxSide: 1600, maxBytes: 180 * 1024 };

const QUALITIES = [0.82, 0.74, 0.66, 0.58, 0.5];

function draw(bitmap: ImageBitmap, maxSide: number) {
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  if (!context) return null;
  // white behind see-through PNGs, so they do not turn black
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.imageSmoothingQuality = "high";
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas;
}

const encode = (canvas: HTMLCanvasElement, type: string, quality: number) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));

let webpSupport: Promise<boolean> | undefined;
/** Most browsers can save WebP; some (older iPhones) cannot and get JPEG. */
function canSaveWebp() {
  webpSupport ??= (async () => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 2;
    const blob = await encode(canvas, "image/webp", 0.8);
    return blob?.type === "image/webp";
  })();
  return webpSupport;
}

/**
 * Makes one compressed copy per target from a single photo.
 * Returns null if the browser could not read the photo at all.
 */
export async function compressPhoto(file: File, targets: Target[]): Promise<Blob[] | null> {
  let bitmap: ImageBitmap;
  try {
    // "from-image" turns photos taken sideways the right way up
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    return null;
  }
  try {
    const type = (await canSaveWebp()) ? "image/webp" : "image/jpeg";
    const results: Blob[] = [];
    for (const target of targets) {
      let best: Blob | null = null;
      // Lower the quality step by step, then the size, until it fits.
      search: for (const side of [target.maxSide, target.maxSide * 0.8, target.maxSide * 0.64]) {
        const canvas = draw(bitmap, Math.round(side));
        if (!canvas) return null;
        for (const quality of QUALITIES) {
          const blob = await encode(canvas, type, quality);
          if (!blob) return null;
          best = blob;
          if (blob.size <= target.maxBytes) break search;
        }
      }
      if (!best) return null;
      results.push(best);
    }
    return results;
  } finally {
    bitmap.close();
  }
}

export function imageExtension(blob: Blob) {
  return blob.type === "image/webp" ? "webp" : blob.type === "image/png" ? "png" : "jpg";
}
