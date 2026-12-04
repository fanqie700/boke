const DEFAULT_MAX_DIMENSION = 1568;
const DEFAULT_QUALITY = 0.8;
const DEFAULT_MAX_BYTES = 4 * 1024 * 1024;

export function estimateDataUrlBytes(dataUrl: string): number {
  const comma = dataUrl.indexOf(",");
  if (comma === -1) return 0;
  const base64 = dataUrl.slice(comma + 1);
  const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
  return Math.max(0, Math.floor((base64.length * 3) / 4) - padding);
}

export async function compressImageToDataUrl(
  file: File | Blob,
  maxDimension = DEFAULT_MAX_DIMENSION,
  quality = DEFAULT_QUALITY,
  maxBytes = DEFAULT_MAX_BYTES
): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImage(objectUrl);

    if (
      img.naturalWidth <= maxDimension &&
      img.naturalHeight <= maxDimension &&
      file.size <= maxBytes
    ) {
      return await readAsDataUrl(file);
    }

    let dimension = maxDimension;
    let currentQuality = quality;
    let dataUrl = "";

    for (let attempt = 0; attempt < 6; attempt += 1) {
      const { width, height } = fitWithin(img.naturalWidth, img.naturalHeight, dimension);
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return await readAsDataUrl(file);

      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);

      dataUrl = canvas.toDataURL("image/jpeg", currentQuality);
      if (estimateDataUrlBytes(dataUrl) <= maxBytes) {
        return dataUrl;
      }

      if (currentQuality > 0.5) {
        currentQuality = Math.max(0.5, currentQuality - 0.15);
      } else {
        dimension = Math.round(dimension * 0.75);
        currentQuality = 0.7;
      }
    }

    return dataUrl;
  } catch {
    return await readAsDataUrl(file);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function fitWithin(w: number, h: number, max: number) {
  if (w <= max && h <= max) return { width: w, height: h };
  const ratio = w > h ? max / w : max / h;
  return { width: Math.round(w * ratio), height: Math.round(h * ratio) };
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function readAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}