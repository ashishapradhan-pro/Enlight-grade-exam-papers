import type { UploadedPaperFile } from '../types';

export const ACCEPTED_FILE_EXTENSIONS = '.pdf,.png,.jpg,.jpeg,.webp,.gif,.txt,.md';
export const MAX_FILE_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB per file

const TEXT_EXTENSIONS = new Set(['.txt', '.md', '.csv']);
const IMAGE_MIME_PREFIX = 'image/';

function getExt(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot >= 0 ? name.slice(dot).toLowerCase() : '';
}

function readAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error(`Could not read ${file.name}.`));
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

export async function processUploadedFile(file: File): Promise<UploadedPaperFile> {
  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new Error(`"${file.name}" exceeds the 15 MB limit. Please compress or split it.`);
  }

  const ext = getExt(file.name);
  const mime = (file.type || '').toLowerCase();
  const id = `file-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  if (TEXT_EXTENSIONS.has(ext) || mime.startsWith('text/')) {
    const textContent = await readAsText(file);
    if (!textContent.trim()) {
      throw new Error(`"${file.name}" appears to be empty.`);
    }
    return {
      id,
      name: file.name,
      mimeType: mime || 'text/plain',
      size: file.size,
      textContent,
    };
  }

  if (mime === 'application/pdf' || ext === '.pdf') {
    const base64 = await readAsBase64(file);
    return {
      id,
      name: file.name,
      mimeType: 'application/pdf',
      size: file.size,
      base64,
    };
  }

  if (mime.startsWith(IMAGE_MIME_PREFIX) || ['.png', '.jpg', '.jpeg', '.webp', '.gif'].includes(ext)) {
    const base64 = await readAsBase64(file);
    const previewUrl = URL.createObjectURL(file);
    const resolvedMime =
      mime === 'image/jpg'
        ? 'image/jpeg'
        : mime || (ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg');
    return {
      id,
      name: file.name,
      mimeType: resolvedMime,
      size: file.size,
      base64,
      previewUrl,
    };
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
