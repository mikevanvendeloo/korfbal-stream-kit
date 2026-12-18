import {downloadFile} from "./download";

function getApiBaseUrl() {
  // In de browser is window.location.origin de base URL
  // In Docker is dit de nginx container zelf die de /api proxied naar de backend
  if (typeof window !== 'undefined') {
    return `${window.location.origin}/api`;
  }
  return '/api';
}

export function getSocketUrl() {
  if (typeof window !== 'undefined') {
    // Altijd dezelfde origin als de pagina: nginx (Docker) en de Vite dev server (proxy) sturen
    // /socket.io door naar de API. Een vaste poort klopt niet overal (localtest draait de API op 3334).
    return window.location.origin;
  }
  return 'http://localhost:3333';
}

export function createUrl(path: string): URL {
  const base = getApiBaseUrl();
  // Als path al met /api begint, gebruik dan alleen de base origin
  if (path.startsWith('/api')) {
    return new URL(path, typeof window !== 'undefined' ? window.location.origin : 'http://localhost');
  }
  // Als path met /uploads begint, gebruik dan de base origin (nginx proxied dit naar backend /storage)
  if (path.startsWith('/uploads')) {
    return new URL(path, typeof window !== 'undefined' ? window.location.origin : 'http://localhost');
  }
  // Als path met /storage begint, gebruik dan de base origin (nginx proxied dit naar backend /storage)
  if (path.startsWith('/storage')) {
    return new URL(path, typeof window !== 'undefined' ? window.location.origin : 'http://localhost');
  }
  return new URL(path, base);
}

export type Sponsor = {
  id: number;
  name: string;
  type: 'premium' | 'goud' | 'zilver' | 'brons' | 'event';
  /** File name, set by an upload; null without a logo */
  logoUrl: string | null;
  /** URL to show the logo (`/uploads/sponsors/<slug>/<file>`), built by the API; null without a logo */
  logoSrc?: string | null;
  websiteUrl: string;
  categories?: string | null;
  displayName?: string | null;
  enabled: boolean;
  createdAt: string;
};

/** enabled: whether the own organization's sponsor slides use the image (images are shared by all organizations). */
export type PlayerImage = { id: number; subject: string; filename: string; createdAt: string; enabled: boolean };

export type SponsorRow = { subject: string; image1: string; image2: string; image3: string };

export type SponsorInput = {
  name: string;
  type: Sponsor['type'];
  websiteUrl: string;
  logoUrl?: string;
  displayName?: string;
  enabled?: boolean;
};

export type SponsorUpdate = Partial<SponsorInput> & { id: number };

export type Paginated<T> = {
  items: T[];
  page: number;
  limit: number;
  total: number;
  pages: number;
};

export type ScoreboardItem = { status: string; home: number; guest: number };
export type ShotclockItem = { status: string; time: number; color?: 'green' | 'orange' | 'red' };
export type MatchClockItem = { status: string; minute: string; second: string; period: 0 | 1 | 2 };

export type MatchSchedule = {
  id: number;
  externalId: string;
  date: string; // ISO
  homeTeamName: string;
  awayTeamName: string;
  accommodationName?: string | null;
  accommodationRoute?: string | null;
  attendanceTime?: string | null;
  isPracticeMatch: boolean;
  isHomeMatch: boolean;
  isCompetitiveMatch: boolean;
  fieldName?: string | null;
  refereeName?: string | null;
  reserveRefereeName?: string | null;
  homeScore?: number | null;
  awayScore?: number | null;
  color?: string | null;
};

// -------- vMix --------
export async function vmixSetTimer(seconds: number): Promise<{ ok: boolean; seconds: number; instance: string }> {

  const url = createUrl('/api/vmix/set-timer');
  const res = await fetch(url.toString(), {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({seconds: seconds}),
  });
  if (!res.ok) {
    const msg = await res.text();
    throw new Error(`Failed to set timer: ${res.status} ${msg}`);
  }
  return res.json();
}

export async function fetchSponsors(params: {
  type?: Sponsor['type'] | Sponsor['type'][];
  enabledOnly?: boolean;
  page?: number;
  limit?: number
}): Promise<Paginated<Sponsor>> {
  const url = createUrl('/api/sponsors');
  if (params.type) {
    if (Array.isArray(params.type)) {
      params.type.forEach(t => url.searchParams.append('type', t));
    } else {
      url.searchParams.set('type', params.type);
    }
  }
  if (params.enabledOnly) url.searchParams.set('enabledOnly', 'true');
  if (params.page) url.searchParams.set('page', String(params.page));
  if (params.limit) url.searchParams.set('limit', String(params.limit));
  const res = await fetch(url.toString());
  if (!res.ok) {
    throw new Error(`Failed to load sponsors: ${res.status}`);
  }
  return res.json();
}

export async function createSponsor(input: SponsorInput): Promise<Sponsor> {
  const url = createUrl('/api/sponsors');
  const res = await fetch(url.toString(), {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(input),
  });
  if (!res.ok) throw new Error(`Failed to create sponsor: ${res.status}`);
  return res.json();
}

export async function updateSponsor(id: number, input: Partial<SponsorInput>): Promise<Sponsor> {
  const url = createUrl(`/api/sponsors/${id}`);
  const res = await fetch(url.toString(), {
    method: 'PUT',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(input),
  });
  if (!res.ok) throw new Error(`Failed to update sponsor: ${res.status}`);
  return res.json();
}

export async function deleteSponsor(id: number): Promise<void> {
  const url = createUrl(`/api/sponsors/${id}`);
  const res = await fetch(url.toString(), {method: 'DELETE'});
  if (!res.ok) throw new Error(`Failed to delete sponsor: ${res.status}`);
}

export async function uploadSponsorsExcel(file: File): Promise<any> {
  const url = createUrl('/api/sponsors/upload-excel');
  const form = new FormData();
  form.append('file', file, file.name);
  const res = await fetch(url.toString(), {method: 'POST', body: form as any});
  if (!res.ok) throw new Error(`Failed to upload sponsors: ${res.status}`);
  return res.json();
}

export async function uploadSponsorLogo(id: number, file: File): Promise<Sponsor> {
  const url = createUrl(`/api/sponsors/${id}/logo`);
  const form = new FormData();
  form.append('file', file, file.name);
  const res = await fetch(url.toString(), { method: 'POST', body: form as any });
  if (!res.ok) throw new Error(`Failed to upload logo: ${await extractError(res)}`);
  return res.json();
}

export async function downloadAllSponsorLogos(): Promise<void> {
  const url = createUrl('/api/sponsors/logos/download');
  const res = await fetch(url.toString());
  if (!res.ok) throw new Error(`Failed to download logos: ${await extractError(res)}`);
  const blob = await res.blob();
  downloadFile(blob, 'sponsor-logos.zip');
}

export async function fetchScoreboard(): Promise<ScoreboardItem[]> {
  const url = createUrl('/api/scoreboard');
  const res = await fetch(url.toString());
  if (!res.ok) {
    throw new Error(`Failed to load scoreboard: ${res.status}`);
  }
  return res.json();
}

export async function fetchShotclock(): Promise<ShotclockItem[]> {
  const url = createUrl('/api/scoreboard/shotclock');
  const res = await fetch(url.toString());
  if (!res.ok) {
    throw new Error(`Failed to load shotclock: ${res.status}`);
  }
  return res.json();
}

export async function fetchMatchClock(): Promise<MatchClockItem[]> {
  const url = createUrl('/api/scoreboard/clock');
  const res = await fetch(url.toString());
  if (!res.ok) {
    throw new Error(`Failed to load match clock: ${res.status}`);
  }
  return res.json();
}

export async function fetchMatchSchedule(params: { date: string; location?: 'HOME' | 'AWAY' | 'ALL' }): Promise<{
  items: MatchSchedule[];
  count: number;
  date: string
}> {
  // Legacy alias: now served by match schedule endpoint
  const url = createUrl('/api/match/matches/schedule');

  url.searchParams.set('date', params.date);
  if (params.location) url.searchParams.set('location', params.location);
  const res = await fetch(url.toString());
  if (!res.ok) {
    throw new Error(`Wedstrijdprogramma laden mislukt (${res.status})`);
  }
  return res.json();
}

export type MatchScheduleImportSeasonCount = { seasonId: number; name: string; count: number };
export type MatchScheduleImportResult = {
  ok: boolean;
  /** The date that was imported from: ISO day (YYYY-MM-DD) or a range like 30-weeks */
  date?: string;
  inserted: number;
  updated: number;
  total: number;
  /** Imported matches per season (derived from the match date), newest season first. */
  bySeason: MatchScheduleImportSeasonCount[];
};

/** A refused match import or connection test: the API's `error` with its category `code` and `hint`. */
export class MatchImportError extends Error {
  constructor(message: string, readonly code?: string, readonly hint?: string) {
    super(message);
    this.name = 'MatchImportError';
  }
}

/** Reads `{error, code, hint}` of a failed match import / connection test into a MatchImportError. */
export async function matchImportError(res: Response, fallback: string): Promise<MatchImportError> {
  const body: { error?: unknown; code?: unknown; hint?: unknown } = await res.json().catch(() => ({}));
  const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v : undefined);
  return new MatchImportError(text(body?.error) ?? `${fallback} (${res.status})`, text(body?.code), text(body?.hint));
}

/** `date`: DD-MM-JJJJ, a range like 30-weeks (default, from the current week), or `indoor` (from the indoor start date of the active season). */
export async function importMatchSchedule(params?: { date?: string; location?: 'HOME' | 'AWAY' | 'ALL' }): Promise<MatchScheduleImportResult> {
  const url = createUrl('/api/match/matches/schedule/import');
  if (params?.date) url.searchParams.set('date', params.date);
  if (params?.location) url.searchParams.set('location', params.location);

  const res = await fetch(url.toString(), {method: 'POST'});
  if (!res.ok) throw await matchImportError(res, 'Wedstrijden importeren mislukt');
  return res.json();
}


export async function listPlayerImages(): Promise<{ items: PlayerImage[] }> {
  const url = createUrl('/api/players/images');
  const res = await fetch(url.toString());
  if (!res.ok) throw new Error(`Failed to load player images: ${res.status}`);
  return res.json();
}

export async function uploadPlayerImage(subject: string | undefined, file: File): Promise<PlayerImage> {
  const url = createUrl('/api/players/images');
  const form = new FormData();
  if (subject && subject.trim() !== '') form.append('subject', subject);
  form.append('file', file, file.name);
  const res = await fetch(url.toString(), {method: 'POST', body: form as any});
  if (!res.ok) throw new Error(`Failed to upload player image: ${res.status}`);
  return res.json();
}

export async function setPlayerImageEnabled(id: number, enabled: boolean): Promise<PlayerImage> {
  const url = createUrl(`/api/players/images/${id}/enabled`);
  const res = await fetch(url.toString(), {
    method: 'PUT',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({enabled}),
  });
  if (!res.ok) throw new Error(`Failed to switch player image: ${res.status}`);
  return res.json();
}

export async function deletePlayerImage(id: number): Promise<void> {
  const url = createUrl(`/api/players/images/${id}`);
  const res = await fetch(url.toString(), {method: 'DELETE'});
  if (!res.ok) throw new Error(`Failed to delete player image: ${res.status}`);
}

export async function generateSponsorRowsApi(sponsorIds?: number[]): Promise<SponsorRow[]> {
  const url = createUrl('/api/vmix/sponsor-rows');
  const res = await fetch(url.toString(), {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({sponsorIds}),
  });
  if (!res.ok) throw new Error(`Failed to generate sponsor rows: ${res.status}`);
  return res.json();
}

export async function extractError(res: Response): Promise<string> {
  try {
    const ct = res?.headers?.get('content-type') || '';
    if (ct.includes('application/json')) {
      const body: any = await res.json().catch(() => ({}));
      if (body && (body.error || body.message)) return String(body.error || body.message);
    } else if (res.bodyUsed) {
      return await res.text()
    } else {
      return res.statusText;
    }
  } catch (e) {
    console.error('Failed to extract error from response', e);
  }
  return `Request failed (${res.status})`;
}

export async function getSponsorConfig(): Promise<{ namesTypes: string[]; rowsTypes: string[]; slidesTypes: string[] }> {
  const url = createUrl('/api/settings/sponsor-config');
  const res = await fetch(url.toString());
  if (!res.ok) throw new Error(`Failed to load sponsor config: ${res.status}`);
  return res.json();
}

export async function setSponsorConfig(config: { namesTypes: string[]; rowsTypes: string[]; slidesTypes: string[] }): Promise<void> {
  const url = createUrl('/api/settings/sponsor-config');
  const res = await fetch(url.toString(), {
    method: 'PUT',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(config),
  });
  if (!res.ok) throw new Error(`Failed to save sponsor config: ${res.status}`);
}

export async function getScoreboardConfig(): Promise<{ scoreboardUrl: string | null; shotclockUrl: string | null }> {
  const url = createUrl('/api/settings/scoreboard-config');
  const res = await fetch(url.toString());
  if (!res.ok) throw new Error(`Failed to load scoreboard config: ${res.status}`);
  return res.json();
}

export async function setScoreboardConfig(config: { scoreboardUrl: string; shotclockUrl: string }): Promise<void> {
  const url = createUrl('/api/settings/scoreboard-config');
  const res = await fetch(url.toString(), {
    method: 'PUT',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(config),
  });
  if (!res.ok) throw new Error(`Failed to save sponsor config: ${res.status}`);
}
