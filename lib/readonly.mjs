import { chmod, lstat, mkdir, readdir, rename, rm, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

export const READONLY_FILE_MODE = 0o444;
export const WRITABLE_FILE_MODE = 0o666;

export async function lstatOrNull(targetPath) {
  try {
    return await lstat(targetPath);
  } catch (error) {
    if (error && typeof error === "object" && error.code === "ENOENT") {
      return null;
    }
    throw error;
  }
}

export async function isFileReadOnly(filePath) {
  const stat = await lstatOrNull(filePath);
  if (!stat || stat.isSymbolicLink() || !stat.isFile()) {
    return false;
  }
  return (stat.mode & 0o222) === 0;
}

export async function lockFileReadOnly(filePath) {
  const stat = await lstatOrNull(filePath);
  if (!stat || stat.isSymbolicLink() || !stat.isFile()) {
    return;
  }
  await chmod(filePath, READONLY_FILE_MODE);
}

export async function unlockFileWritable(filePath) {
  const stat = await lstatOrNull(filePath);
  if (!stat || stat.isSymbolicLink() || !stat.isFile()) {
    return;
  }
  if ((stat.mode & 0o200) === 0) {
    await chmod(filePath, WRITABLE_FILE_MODE);
  }
}

export async function unlockTreeWritable(rootDir) {
  const stat = await lstatOrNull(rootDir);
  if (!stat || stat.isSymbolicLink() || !stat.isDirectory()) {
    return;
  }
  const entries = await readdir(rootDir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(rootDir, entry.name);
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) {
      await unlockTreeWritable(fullPath);
    } else if (entry.isFile()) {
      await unlockFileWritable(fullPath);
    }
  }
}

export async function writeManagedFile(targetPath, data, { readonly = true } = {}) {
  const parentDir = path.dirname(targetPath);
  await mkdir(parentDir, { recursive: true });
  await unlockFileWritable(targetPath);

  const tempPath = path.join(
    parentDir,
    `.${path.basename(targetPath)}.tmp-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
  );
  try {
    await writeFile(tempPath, data);
    // On Windows, rename fails with EPERM if destination exists and is read-only.
    // We already unlocked targetPath above; remove before rename fallback if needed.
    try {
      await rename(tempPath, targetPath);
    } catch (error) {
      if (error && typeof error === "object" && (error.code === "EPERM" || error.code === "EEXIST")) {
        await unlockFileWritable(targetPath);
        await unlink(targetPath).catch(() => {});
        await rename(tempPath, targetPath);
      } else {
        throw error;
      }
    }
    if (readonly) {
      await lockFileReadOnly(targetPath);
    } else {
      await unlockFileWritable(targetPath);
    }
  } catch (error) {
    await unlockFileWritable(tempPath).catch(() => {});
    await unlink(tempPath).catch(() => {});
    throw error;
  }
}

export async function removeManagedFile(targetPath) {
  const stat = await lstatOrNull(targetPath);
  if (!stat) return;
  if (stat.isSymbolicLink()) {
    throw new Error(`refuse_remove_symlink:${targetPath}`);
  }
  await unlockFileWritable(targetPath);
  await unlink(targetPath);
}

export async function removeManagedDirectory(dirPath) {
  const stat = await lstatOrNull(dirPath);
  if (!stat) return;
  if (stat.isSymbolicLink()) {
    throw new Error(`refuse_remove_symlink:${dirPath}`);
  }
  if (!stat.isDirectory()) {
    await removeManagedFile(dirPath);
    return;
  }
  await unlockTreeWritable(dirPath);
  await rm(dirPath, { recursive: true, force: false });
}

export async function pruneEmptyDirectories(startDir, stopAtDir) {
  let current = path.resolve(startDir);
  const boundary = path.resolve(stopAtDir);
  while (current !== boundary && current.startsWith(boundary + path.sep)) {
    const entries = await readdir(current).catch(() => null);
    if (!entries || entries.length > 0) break;
    await rm(current, { recursive: false }).catch(() => {});
    current = path.dirname(current);
  }
}
