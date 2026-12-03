// Static-site output limits. Kept stable for compatibility with existing deployment targets.
// Every build checks file count, path names, depth and formats.
import { ALLOWED_EXT } from './build.mjs';

export const MAX_FILES = 100;
const NAME = /^[A-Za-z0-9_\-. ]+$/;

/** @param {string[]} files paths relative to the site root */
export function checkOutput(files) {
  const issues = [];
  if (files.length > MAX_FILES) issues.push(`ファイルが ${files.length} 個あります。サイトに含められるのは ${MAX_FILES} 個まで`);
  if (!files.includes('index.html')) issues.push('直下に index.html がありません');
  for (const f of files) {
    const parts = f.split('/');
    if (parts.length > 10) issues.push(`${f}: 階層が深すぎます（10 段まで）`);
    const bad = parts.find(p => !NAME.test(p));
    if (bad) issues.push(`${f}: 名前に使えない文字があります（英数字と _ - . 空白だけ）: ${bad}`);
    const ext = f.includes('.') ? f.split('.').pop().toLowerCase() : '';
    if (!ALLOWED_EXT.has(ext)) issues.push(`${f}: この種類のファイルは上げられません`);
  }
  return issues;
}
