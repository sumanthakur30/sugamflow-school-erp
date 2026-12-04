import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../environments/environment';
import { ApiService } from './api.service';

const ATTACHMENT_CONTENT =
  /^\/api\/student\/attachments\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/content(?:[?#].*)?$/i;
const SIGNED_PREFIX = '/api/student/public/';
const SIGN_BATCH = 200;
const EXPIRY_MARGIN_MS = 30_000;
const BLOB_CACHE_LIMIT = 300;

interface SignedEntry {
  url: string;
  expiresAtMs: number;
}

interface SignedUrlsResponse {
  urls?: Record<string, string>;
  expiresAt?: number;
}

/**
 * Turns stored photo references into URLs an `<img>` can load. A browser image request carries no
 * Authorization header, so vault photos are exchanged for short-lived signed links in one batched
 * call. When signing is unavailable the photo is fetched with the session token as a blob instead.
 */
@Injectable({ providedIn: 'root' })
export class AttachmentUrlService {
  private readonly api = inject(ApiService);
  private readonly base = environment.apiBaseUrl || '';
  private readonly signed = new Map<string, SignedEntry>();
  private readonly blobs = new Map<string, Promise<string | null>>();
  private pending = new Map<string, Array<(url: string | null) => void>>();
  private flushScheduled = false;

  async resolve(raw: string | null | undefined): Promise<string | null> {
    const value = String(raw ?? '').trim();
    if (!value || value === '—' || value === 'on-file') {
      return null;
    }
    if (/^(data:image\/|blob:)/i.test(value)) {
      return value;
    }
    const path = this.toApiPath(value);
    if (!path) {
      return value;
    }
    if (path.startsWith(SIGNED_PREFIX)) {
      return this.absolute(path);
    }
    const match = ATTACHMENT_CONTENT.exec(path);
    if (match) {
      const id = match[1].toLowerCase();
      const signedUrl = await this.signedUrl(id);
      return signedUrl ?? this.authenticatedBlob(path);
    }
    return this.authenticatedBlob(path);
  }

  /** Second attempt after a signed link failed to load (expired, or signing key rotated). */
  async resolveWithSession(raw: string | null | undefined): Promise<string | null> {
    const path = this.toApiPath(String(raw ?? '').trim());
    if (!path || path.startsWith(SIGNED_PREFIX)) {
      return null;
    }
    const match = ATTACHMENT_CONTENT.exec(path);
    if (match) {
      this.signed.delete(match[1].toLowerCase());
    }
    return this.authenticatedBlob(path);
  }

  private toApiPath(value: string): string | null {
    if (value.startsWith('/api/')) {
      return value;
    }
    if (this.base && value.startsWith(`${this.base}/api/`)) {
      return value.slice(this.base.length);
    }
    try {
      const url = new URL(value, window.location.origin);
      if (url.origin === window.location.origin && url.pathname.startsWith('/api/')) {
        return `${url.pathname}${url.search}`;
      }
    } catch {
      return null;
    }
    return null;
  }

  private absolute(path: string): string {
    return path.startsWith('/') ? `${this.base}${path}` : path;
  }

  private signedUrl(id: string): Promise<string | null> {
    const cached = this.signed.get(id);
    if (cached && cached.expiresAtMs - EXPIRY_MARGIN_MS > Date.now()) {
      return Promise.resolve(this.absolute(cached.url));
    }
    return new Promise((resolve) => {
      const waiters = this.pending.get(id) ?? [];
      waiters.push(resolve);
      this.pending.set(id, waiters);
      this.scheduleFlush();
    });
  }

  private scheduleFlush(): void {
    if (this.flushScheduled) {
      return;
    }
    this.flushScheduled = true;
    setTimeout(() => {
      this.flushScheduled = false;
      const batch = this.pending;
      this.pending = new Map();
      const ids = [...batch.keys()];
      for (let i = 0; i < ids.length; i += SIGN_BATCH) {
        void this.signBatch(ids.slice(i, i + SIGN_BATCH), batch);
      }
    }, 0);
  }

  private async signBatch(
    ids: string[],
    waiters: Map<string, Array<(url: string | null) => void>>,
  ): Promise<void> {
    let response: SignedUrlsResponse | null = null;
    try {
      response = await firstValueFrom(
        this.api.post<SignedUrlsResponse>('/api/student/attachments/signed-urls', { ids }),
      );
    } catch {
      response = null;
    }
    const urls = response?.urls ?? {};
    const expiresAtMs = Number(response?.expiresAt ?? 0) * 1000;
    for (const id of ids) {
      const url = urls[id] ?? null;
      if (url && expiresAtMs > Date.now()) {
        this.signed.set(id, { url, expiresAtMs });
      }
      for (const done of waiters.get(id) ?? []) {
        done(url ? this.absolute(url) : null);
      }
    }
  }

  private authenticatedBlob(path: string): Promise<string | null> {
    const cached = this.blobs.get(path);
    if (cached) {
      return cached;
    }
    const pending = firstValueFrom(this.api.getBlob(path))
      .then((blob) => (blob && blob.size > 0 ? URL.createObjectURL(blob) : null))
      .catch(() => {
        this.blobs.delete(path);
        return null;
      });
    this.blobs.set(path, pending);
    if (this.blobs.size > BLOB_CACHE_LIMIT) {
      const oldest = this.blobs.keys().next().value as string;
      const stale = this.blobs.get(oldest);
      this.blobs.delete(oldest);
      void stale?.then((url) => url && URL.revokeObjectURL(url));
    }
    return pending;
  }
}
