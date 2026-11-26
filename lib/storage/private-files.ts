import { mkdir, readFile, writeFile } from "fs/promises";
import path from "path";

import { createServiceStorageClient, isServiceStorageConfigured } from "@/lib/storage/service";

/**
 * Private files the app serves itself after a session check (view proof, UGC deliveries).
 *
 * With Supabase configured the bytes go to a private Storage bucket, so they survive
 * deploys and work on every serverless instance. Without Supabase (local dev) they go to
 * `data/<dir>`. Reads try the bucket first and fall back to disk for files saved before
 * the bucket existed.
 */
export type PrivateFileStore = {
  bucket: string;
  /** Folder under `data/` used when Supabase is not configured. */
  dir: string;
};

function diskPath(store: PrivateFileStore, name: string): string | null {
  const root = path.resolve(process.cwd(), "data", store.dir);
  const full = path.resolve(root, name);
  return full.startsWith(`${root}${path.sep}`) ? full : null;
}

export async function putPrivateFile(
  store: PrivateFileStore,
  name: string,
  bytes: Uint8Array,
  contentType: string,
): Promise<void> {
  if (isServiceStorageConfigured()) {
    const { error } = await createServiceStorageClient()
      .storage.from(store.bucket)
      .upload(name, bytes, { contentType, upsert: false });
    if (error) throw new Error(error.message || "Could not store the file.");
    return;
  }
  if (process.env.NODE_ENV === "production") {
    // A serverless disk is wiped between requests. Refuse rather than lose the file.
    throw new Error("File storage is not configured. Set the Supabase URL and service role key.");
  }
  const full = diskPath(store, name);
  if (!full) throw new Error("Invalid file name.");
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, bytes);
}

export async function getPrivateFile(store: PrivateFileStore, name: string): Promise<Uint8Array | null> {
  if (isServiceStorageConfigured()) {
    const { data, error } = await createServiceStorageClient().storage.from(store.bucket).download(name);
    if (!error && data) return new Uint8Array(await data.arrayBuffer());
  }
  const full = diskPath(store, name);
  if (!full) return null;
  try {
    return new Uint8Array(await readFile(full));
  } catch {
    return null;
  }
}
