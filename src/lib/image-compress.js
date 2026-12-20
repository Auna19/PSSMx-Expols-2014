'use client';

/**
 * Compresses an image File in the browser if it exceeds targetMaxKB (default 285 KB),
 * preserving aspect ratio and capping dimensions at 1600px so phone screenshots and
 * camera photos pass the 300 KB upload limit smoothly.
 */
export async function compressImageIfNeeded(file, targetMaxKB = 285) {
  if (!file || typeof window === 'undefined') return file;
  if (!file.type || !file.type.startsWith('image/') || file.type === 'image/gif') {
    return file;
  }
  const targetBytes = targetMaxKB * 1024;
  if (file.size <= targetBytes) {
    return file;
  }

  let imgUrl = '';
  try {
    imgUrl = URL.createObjectURL(file);
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = imgUrl;
    });

    const naturalW = img.naturalWidth || img.width;
    const naturalH = img.naturalHeight || img.height;
    const dimensionCaps = [1600, 1200, 960, 720];
    const qualities = [0.85, 0.74, 0.62, 0.5, 0.4];

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;

    let bestBlob = null;

    for (const maxDim of dimensionCaps) {
      let width = naturalW;
      let height = naturalH;
      if (width > maxDim || height > maxDim) {
        const ratio = Math.min(maxDim / width, maxDim / height);
        width = Math.max(1, Math.round(width * ratio));
        height = Math.max(1, Math.round(height * ratio));
      }

      canvas.width = width;
      canvas.height = height;
      // Fill white so transparent PNGs never render with a black JPEG background
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);

      for (const q of qualities) {
        const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', q));
        if (!blob) break;
        if (!bestBlob || blob.size < bestBlob.size) {
          bestBlob = blob;
        }
        if (blob.size <= targetBytes) {
          bestBlob = blob;
          break;
        }
      }

      if (bestBlob && bestBlob.size <= targetBytes) break;
    }

    if (!bestBlob || bestBlob.size >= file.size) {
      return file;
    }

    const baseName = file.name.replace(/\.[^.]+$/, '');
    return new File([bestBlob], `${baseName}.jpg`, {
      type: 'image/jpeg',
      lastModified: Date.now(),
    });
  } catch {
    return file;
  } finally {
    if (imgUrl) URL.revokeObjectURL(imgUrl);
  }
}
