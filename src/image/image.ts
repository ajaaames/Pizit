export const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const ACCEPT_ATTR = ".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp";
export const MAX_FILE_BYTES = 40 * 1024 * 1024;
/** Long side of the working image. Board units = pixels of this image. */
export const WORK_MAX = 1600;

export type SourceImage = ImageBitmap | HTMLImageElement;

export interface Crop {
  x: number;
  y: number;
  w: number;
  h: number;
}

export class ImageError extends Error {}

export function sizeOf(img: SourceImage): { width: number; height: number } {
  if (img instanceof HTMLImageElement) return { width: img.naturalWidth, height: img.naturalHeight };
  return { width: img.width, height: img.height };
}

function extensionOk(name: string) {
  return /\.(jpe?g|png|webp)$/i.test(name);
}

/** Decode an uploaded file on the device. Nothing is sent anywhere. */
export async function decodeFile(file: File): Promise<ImageBitmap> {
  const typeOk = file.type ? ACCEPTED_TYPES.includes(file.type) : extensionOk(file.name);
  if (!typeOk) {
    throw new ImageError("That file type isn't supported. Try a JPG, PNG or WebP photo.");
  }
  if (file.size > MAX_FILE_BYTES) {
    throw new ImageError("That photo is too big (over 40 MB). Try a smaller copy.");
  }
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
    if (bmp.width < 64 || bmp.height < 64) {
      bmp.close();
      throw new ImageError("That image is too small to make a puzzle from.");
    }
    return bmp;
  } catch (e) {
    if (e instanceof ImageError) throw e;
    throw new ImageError("Couldn't read that image. It may be damaged or in a format this browser can't open.");
  }
}

/** Load an image from a URL (presets, including SVG). */
export async function decodeUrl(url: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.decoding = "async";
  img.src = url;
  try {
    await img.decode();
  } catch {
    throw new ImageError("Couldn't load that picture. Check your connection and try again.");
  }
  return img;
}

/** Biggest centered crop with the given aspect (width / height). null = whole image. */
export function centeredCrop(width: number, height: number, aspect: number | null): Crop {
  if (!aspect) return { x: 0, y: 0, w: width, h: height };
  let w = width;
  let h = w / aspect;
  if (h > height) {
    h = height;
    w = h * aspect;
  }
  return { x: (width - w) / 2, y: (height - h) / 2, w, h };
}

/** Crop window state: zoom (1 = biggest crop) and center in source pixels. */
export interface CropView {
  zoom: number;
  cx: number;
  cy: number;
}

export function cropFrom(width: number, height: number, aspect: number | null, view: CropView): Crop {
  const base = centeredCrop(width, height, aspect);
  const w = base.w / view.zoom;
  const h = base.h / view.zoom;
  const x = Math.min(width - w, Math.max(0, view.cx - w / 2));
  const y = Math.min(height - h, Math.max(0, view.cy - h / 2));
  return { x, y, w, h };
}

export interface WorkingImage {
  bitmap: ImageBitmap;
  blob: Blob;
  width: number;
  height: number;
}

/** Crop and downscale to the working resolution. Returns a bitmap for drawing and a blob for saving. */
export async function makeWorkingImage(src: SourceImage, crop: Crop): Promise<WorkingImage> {
  const scale = Math.min(1, WORK_MAX / Math.max(crop.w, crop.h));
  const width = Math.max(1, Math.round(crop.w * scale));
  const height = Math.max(1, Math.round(crop.h * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(src, crop.x, crop.y, crop.w, crop.h, 0, 0, width, height);
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new ImageError("Couldn't prepare the image."))), "image/jpeg", 0.92),
  );
  const bitmap = await createImageBitmap(canvas);
  return { bitmap, blob, width, height };
}

export async function bitmapFromBlob(blob: Blob): Promise<ImageBitmap> {
  return createImageBitmap(blob);
}
