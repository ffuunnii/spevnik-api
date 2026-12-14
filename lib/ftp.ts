import { Client } from 'basic-ftp';
import { randomUUID } from 'node:crypto';
import path from 'node:path';

async function withFtp<T>(fn: (client: Client) => Promise<T>): Promise<T> {
  const client = new Client();
  try {
    await client.access({
      host: process.env.FTP_HOST,
      user: process.env.FTP_USER,
      password: process.env.FTP_PASS,
      secure: process.env.FTP_SECURE === 'true',
    });
    return await fn(client);
  } finally {
    client.close();
  }
}

const publicBaseUrl = () => process.env.RECORDING_URL ?? '';

/** Uploads a local file under a random name and returns its public URL. */
export async function uploadFile(localPath: string, originalName: string): Promise<string> {
  const remoteName = `${randomUUID()}${path.extname(originalName).toLowerCase()}`;
  await withFtp((client) => client.uploadFrom(localPath, remoteName));
  return `${publicBaseUrl()}${remoteName}`;
}

/**
 * Removes a previously uploaded file, given its public URL. Best effort: a missing file is
 * logged, not thrown, so a DB row can always be cleaned up.
 */
export async function removeFileByUrl(url: string): Promise<void> {
  const base = publicBaseUrl();
  if (!base || !url.startsWith(base)) return;
  const remoteName = url.slice(base.length);
  if (!/^[\w.-]+$/.test(remoteName)) return; // never touch anything outside the upload folder
  try {
    await withFtp((client) => client.remove(remoteName));
  } catch (err) {
    console.warn(`Could not remove FTP file ${remoteName}:`, err);
  }
}

export async function removeFilesByUrl(urls: string[]): Promise<void> {
  for (const url of urls) await removeFileByUrl(url);
}
