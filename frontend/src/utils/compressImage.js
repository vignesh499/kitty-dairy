/**
 * Compresses an image File into a compact base64 Data URL (WebP/JPEG).
 * Keeps diary photos crisp on screen while slashing payload size by 80–95%
 * so saves are instant and never hit server/MongoDB size limits.
 */
export function compressImage(file, { maxWidth = 1200, maxHeight = 1200, quality = 0.8 } = {}) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      // Keep animated GIFs as-is if small enough
      if (file.type === 'image/gif' && file.size <= 1.5 * 1024 * 1024) {
        return resolve(reader.result);
      }

      const img = new Image();
      img.onerror = () => resolve(reader.result);
      img.onload = () => {
        let { width, height } = img;
        const scale = Math.min(1, maxWidth / width, maxHeight / height);
        width = Math.round(width * scale);
        height = Math.round(height * scale);

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(reader.result);

        ctx.drawImage(img, 0, 0, width, height);

        // Prefer WebP when supported, fallback to JPEG
        const webp = canvas.toDataURL('image/webp', quality);
        const compressed = webp.startsWith('data:image/webp')
          ? webp
          : canvas.toDataURL('image/jpeg', quality);

        // Only use compressed version if it's actually smaller
        resolve(compressed.length < reader.result.length ? compressed : reader.result);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}
