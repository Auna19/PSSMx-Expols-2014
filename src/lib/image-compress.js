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

  try {
    const imgUrl = URL.createObjectURL(file);
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = imgUrl;
    });
    URL.revokeObjectURL(imgUrl);

    const maxDim = 1600;
    let width = img.naturalWidth || img.width;
    let height = img.naturalHeight || img.height;
    if (width > maxDim || height > maxDim) {
      const ratio = Math.min(maxDim / width, maxDim / height);
      width = Math.max(1, Math.round(width * ratio));
      height = Math.max(1, Math.round(height * ratio));
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.drawImage(img, 0, 0, width, height);

    const qualities = [0.82, 0.7, 0.58, 0.45, 0.35];
    let bestBlob = null;
    for (const q of qualities) {
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', q));
      if (!blob) break;
      bestBlob = blob;
      if (blob.size <= targetBytes) break;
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
  }
}
