/**
 * Compresses a user-selected pet photo strictly on the client side into a small
 * square WebP data URL (JPEG fallback), targeting ~15–35 KB so photos store
 * reliably inside Cloudflare D1 on the 100% free tier.
 */
export function compressPetPhotoFile(file: File, maxDim = 320): Promise<string> {
  if (!file.type.startsWith('image/')) {
    return Promise.reject(new Error('Selecione um arquivo de imagem (JPG, PNG ou WebP).'));
  }
  if (file.size > 15 * 1024 * 1024) {
    return Promise.reject(new Error('A imagem é muito grande (máx. 15 MB).'));
  }

  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.decoding = 'async';

    img.onload = () => {
      try {
        const size = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
        const sx = Math.max(0, Math.floor(((img.naturalWidth || img.width) - size) / 2));
        const sy = Math.max(0, Math.floor(((img.naturalHeight || img.height) - size) / 2));

        const canvas = document.createElement('canvas');
        canvas.width = maxDim;
        canvas.height = maxDim;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          reject(new Error('Não foi possível processar a foto neste navegador.'));
          return;
        }

        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, sx, sy, size, size, 0, 0, maxDim, maxDim);

        let dataUrl = canvas.toDataURL('image/webp', 0.82);
        if (!dataUrl.startsWith('data:image/webp')) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        }
        // Extra safety pass if a noisy photo exceeded ~180 KB base64
        if (dataUrl.length > 180_000) {
          const smaller = canvas.toDataURL('image/webp', 0.68);
          if (smaller.startsWith('data:image/webp')) dataUrl = smaller;
          else dataUrl = canvas.toDataURL('image/jpeg', 0.68);
        }

        URL.revokeObjectURL(objectUrl);
        resolve(dataUrl);
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err instanceof Error ? err : new Error('Erro ao comprimir a imagem.'));
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Não foi possível ler a imagem selecionada.'));
    };

    img.src = objectUrl;
  });
}
