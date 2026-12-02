/**
 * Compress uploaded image files on the client so Data URLs stay visually sharp
 * while remaining safely under Firestore's 1 MB per-document limit.
 */
export function compressImageFile(file, maxWidth = 1000, quality = 0.82) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result || file.type === 'image/svg+xml') {
        resolve(result);
        return;
      }
      const img = new window.Image();
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        let width = Math.max(1, Math.round(img.width * scale));
        let height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');

        const isTransparentPng =
          file.type === 'image/png' &&
          (file.name.toLowerCase().includes('logo') || file.name.toLowerCase().includes('crest'));
        const outType = isTransparentPng ? 'image/png' : 'image/jpeg';

        canvas.width = width;
        canvas.height = height;
        ctx.drawImage(img, 0, 0, width, height);

        let currentQuality = quality;
        let output = canvas.toDataURL(outType, currentQuality);

        // Ensure Base64 payload fits comfortably inside a single Firestore document (< ~550 KB)
        while (output.length > 550000 && (currentQuality > 0.45 || width > 640)) {
          if (currentQuality > 0.5) {
            currentQuality = Math.max(0.45, currentQuality - 0.12);
          } else {
            width = Math.round(width * 0.8);
            height = Math.round(height * 0.8);
            canvas.width = width;
            canvas.height = height;
            ctx.drawImage(img, 0, 0, width, height);
          }
          output = canvas.toDataURL('image/jpeg', currentQuality);
        }

        resolve(output);
      };
      img.onerror = () => resolve(result);
      img.src = result;
    };
    reader.readAsDataURL(file);
  });
}
