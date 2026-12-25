import type { UploadedPaperFile } from '../types';

export const ACCEPTED_FILE_EXTENSIONS = '.pdf,.png,.jpg,.jpeg,.webp,.gif,.txt,.md';
export const MAX_FILE_SIZE_BYTES = 20 * 1024 * 1024; // 20 MB per file

const PDF_COMPRESS_THRESHOLD_BYTES = 2.2 * 1024 * 1024; // Compress large PDFs for serverless payload limits
const IMAGE_COMPRESS_THRESHOLD_BYTES = 1.4 * 1024 * 1024;
const TARGET_TOTAL_PDF_JPEG_BYTES = 2.4 * 1024 * 1024;
const MAX_PDF_PAGES = 14;

const TEXT_EXTENSIONS = new Set(['.txt', '.md', '.csv']);
const IMAGE_MIME_PREFIX = 'image/';

function getExt(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot >= 0 ? name.slice(dot).toLowerCase() : '';
}

function readAsBase64(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Could not read uploaded file.'));
    reader.readAsDataURL(file);
  });
}

function readAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error(`Could not read ${file.name}.`));
    reader.readAsText(file);
  });
}

function dataUrlToBase64(dataUrl: string): string {
  const idx = dataUrl.indexOf(',');
  return idx >= 0 ? dataUrl.slice(idx + 1) : dataUrl;
}

function estimateBase64Bytes(base64: string): number {
  return Math.floor((base64.length * 3) / 4);
}

async function compressImageFile(file: File): Promise<{ base64: string; mimeType: string; size: number }> {
  const imgUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(`Could not decode image ${file.name}.`));
      el.src = imgUrl;
    });

    const maxDim = 1600;
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable for image compression.');

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
    const base64 = dataUrlToBase64(dataUrl);
    return {
      base64,
      mimeType: 'image/jpeg',
      size: estimateBase64Bytes(base64),
    };
  } finally {
    URL.revokeObjectURL(imgUrl);
  }
}

async function renderPdfToCompressedPages(file: File): Promise<UploadedPaperFile[] | null> {
  try {
    const pdfjsLib = await import('pdfjs-dist');
    const workerModule = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
    pdfjsLib.GlobalWorkerOptions.workerSrc = workerModule.default;

    const buffer = await file.arrayBuffer();
    const loadingTask = pdfjsLib.getDocument({ data: buffer });
    const pdf = await loadingTask.promise;
    const pageCount = Math.min(pdf.numPages, MAX_PDF_PAGES);
    if (pageCount <= 0) return null;

    const perPageBudget = TARGET_TOTAL_PDF_JPEG_BYTES / pageCount;
    const qualityLevels = perPageBudget < 180 * 1024 ? [0.62, 0.48] : [0.74, 0.58, 0.45];
    const maxDims = perPageBudget < 180 * 1024 ? [1200, 1000] : [1450, 1200, 1000];

    const pages: UploadedPaperFile[] = [];
    const baseName = file.name.replace(/\.pdf$/i, '');

    for (let p = 1; p <= pageCount; p++) {
      const page = await pdf.getPage(p);
      const baseViewport = page.getViewport({ scale: 1 });
      let chosenBase64 = '';
      let chosenBytes = 0;

      for (let attempt = 0; attempt < qualityLevels.length; attempt++) {
        const scale = Math.min(
          2,
          maxDims[attempt] / Math.max(baseViewport.width || 1, baseViewport.height || 1),
        );
        const viewport = page.getViewport({ scale });
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(viewport.width));
        canvas.height = Math.max(1, Math.round(viewport.height));
        const ctx = canvas.getContext('2d');
        if (!ctx) return null;

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        await page.render({ canvas, canvasContext: ctx, viewport }).promise;
        const dataUrl = canvas.toDataURL('image/jpeg', qualityLevels[attempt]);
        chosenBase64 = dataUrlToBase64(dataUrl);
        chosenBytes = estimateBase64Bytes(chosenBase64);

        if (chosenBytes <= perPageBudget || attempt === qualityLevels.length - 1) {
          break;
        }
      }

      pages.push({
        id: `file-${Date.now()}-p${p}-${Math.random().toString(36).slice(2, 7)}`,
        name: `${baseName} (p.${p}).jpg`,
        mimeType: 'image/jpeg',
        size: chosenBytes,
        base64: chosenBase64,
      });
    }

    await loadingTask.destroy();
    return pages;
  } catch (err) {
    console.warn('PDF compression fallback to raw upload:', err);
    return null;
  }
}

export async function processUploadedFile(file: File): Promise<UploadedPaperFile[]> {
  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new Error(`"${file.name}" exceeds the 20 MB limit. Please compress or split it.`);
  }

  const ext = getExt(file.name);
  const mime = (file.type || '').toLowerCase();
  const id = `file-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  if (TEXT_EXTENSIONS.has(ext) || mime.startsWith('text/')) {
    const textContent = await readAsText(file);
    if (!textContent.trim()) {
      throw new Error(`"${file.name}" appears to be empty.`);
    }
    return [
      {
        id,
        name: file.name,
        mimeType: mime || 'text/plain',
        size: file.size,
        textContent,
      },
    ];
  }

  if (mime === 'application/pdf' || ext === '.pdf') {
    if (file.size > PDF_COMPRESS_THRESHOLD_BYTES) {
      const compressedPages = await renderPdfToCompressedPages(file);
      if (compressedPages && compressedPages.length > 0) {
        return compressedPages;
      }
    }
    const base64 = await readAsBase64(file);
    return [
      {
        id,
        name: file.name,
        mimeType: 'application/pdf',
        size: file.size,
        base64,
      },
    ];
  }

  if (mime.startsWith(IMAGE_MIME_PREFIX) || ['.png', '.jpg', '.jpeg', '.webp', '.gif'].includes(ext)) {
    const previewUrl = URL.createObjectURL(file);
    if (file.size > IMAGE_COMPRESS_THRESHOLD_BYTES) {
      try {
        const compressed = await compressImageFile(file);
        return [
          {
            id,
            name: file.name,
            mimeType: compressed.mimeType,
            size: compressed.size,
            base64: compressed.base64,
            previewUrl,
          },
        ];
      } catch {
        // Fall through to raw base64 if canvas compression fails
      }
    }
    const base64 = await readAsBase64(file);
    const resolvedMime =
      mime === 'image/jpg'
        ? 'image/jpeg'
        : mime || (ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg');
    return [
      {
        id,
        name: file.name,
        mimeType: resolvedMime,
        size: file.size,
        base64,
        previewUrl,
      },
    ];
  }

  throw new Error(
    `"${file.name}" is not a supported format. Upload PDF, PNG, JPG, WebP, TXT, or MD files.`,
  );
}

export function revokeFilePreviews(files: UploadedPaperFile[]): void {
  for (const file of files) {
    if (file.previewUrl) {
      URL.revokeObjectURL(file.previewUrl);
    }
  }
}

export function stripFileForRequest(file: UploadedPaperFile) {
  return {
    id: file.id,
    name: file.name,
    mimeType: file.mimeType,
    size: file.size,
    base64: file.base64,
    textContent: file.textContent,
  };
}
