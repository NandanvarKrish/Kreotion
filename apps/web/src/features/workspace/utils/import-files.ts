import type {
  ImportAttachmentFileInput,
  ImportMarkdownFileInput,
} from '@kreotion/shared';

export interface StagedImportPayload {
  sourceLabel: string;
  markdownFiles: ImportMarkdownFileInput[];
  attachments: ImportAttachmentFileInput[];
  hasObsidianConfig: boolean;
}

const SKIPPED_BINARY_EXT = /\.(ds_store|lock)$/i;

async function readFileAsText(file: File): Promise<string> {
  if (typeof file.text === 'function') {
    return file.text();
  }
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      resolve(typeof reader.result === 'string' ? reader.result : '');
    };
    reader.onerror = () => {
      reject(new Error(`Failed to read ${file.name}`));
    };
    reader.readAsText(file);
  });
}

async function readFileAsBase64(file: File): Promise<string> {
  if (typeof file.arrayBuffer === 'function') {
    const buffer = await file.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    let binary = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
    }
    return btoa(binary);
  }

  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => {
      reject(new Error(`Failed to read binary ${file.name}`));
    };
    reader.readAsDataURL(file);
  });
}

function stripCommonRootPrefix(paths: string[]): {
  strippedPaths: string[];
  rootLabel: string | null;
} {
  if (paths.length === 0) return { strippedPaths: [], rootLabel: null };
  const firstSegments = paths.map((p) => p.split('/')[0] ?? '');
  const candidate = firstSegments[0];
  if (
    candidate &&
    paths.every((p) => p.includes('/') && p.startsWith(`${candidate}/`))
  ) {
    return {
      strippedPaths: paths.map((p) => p.slice(candidate.length + 1)),
      rootLabel: candidate,
    };
  }
  return { strippedPaths: paths, rootLabel: null };
}

export async function buildImportPayloadFromFiles(
  fileList: File[],
  isFolderMode: boolean,
): Promise<StagedImportPayload> {
  const rawPaths = fileList.map((f) => {
    const rel = f.webkitRelativePath;
    return isFolderMode && rel ? rel.replace(/\\/g, '/') : f.name;
  });

  const { strippedPaths, rootLabel } = isFolderMode
    ? stripCommonRootPrefix(rawPaths)
    : { strippedPaths: rawPaths, rootLabel: null };

  const markdownFiles: ImportMarkdownFileInput[] = [];
  const attachments: ImportAttachmentFileInput[] = [];
  let hasObsidianConfig = false;
  let totalBytes = 0;
  const MAX_SINGLE_FILE_BYTES = 25 * 1024 * 1024;
  const MAX_TOTAL_IMPORT_BYTES = 120 * 1024 * 1024;

  for (let i = 0; i < fileList.length; i += 1) {
    const file = fileList[i];
    const relPath = strippedPaths[i];
    if (!file || !relPath) continue;

    if (relPath.split('/').some((seg) => seg === '.obsidian')) {
      hasObsidianConfig = true;
      continue;
    }

    if (
      relPath.split('/').some((seg) => seg === '.git' || seg === '.kreotion') ||
      SKIPPED_BINARY_EXT.test(relPath) ||
      file.name.startsWith('._')
    ) {
      continue;
    }

    if (file.size > MAX_SINGLE_FILE_BYTES) {
      throw new Error(
        `File "${relPath}" exceeds the 25 MB per-file import limit.`,
      );
    }
    totalBytes += file.size;
    if (totalBytes > MAX_TOTAL_IMPORT_BYTES) {
      throw new Error(
        'Selected import payload exceeds the 120 MB batch safety limit.',
      );
    }

    if (/\.(md|markdown)$/i.test(file.name)) {
      const content = await readFileAsText(file);
      markdownFiles.push({
        relativePath: relPath,
        content,
      });
    } else {
      const base64Data = await readFileAsBase64(file);
      attachments.push({
        relativePath: relPath,
        mimeType: file.type || 'application/octet-stream',
        base64Data,
        sizeBytes: file.size,
      });
    }
  }

  return {
    sourceLabel:
      rootLabel ??
      (fileList.length === 1
        ? (fileList[0]?.name ?? '1 file')
        : `${String(fileList.length)} selected files`),
    markdownFiles,
    attachments,
    hasObsidianConfig,
  };
}
