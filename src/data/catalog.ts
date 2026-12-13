// Loads the nightly card index on the phone.
//
// The index is a static JSON file per game, published by the
// "Nightly card index" GitHub Actions workflow. The app downloads each file
// at most once a day and keeps a copy for offline use.

import Constants from 'expo-constants';
import { File, Paths } from 'expo-file-system';
import type { CardRecord, GameIndex, GameKey } from './types';

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

function indexBaseUrl(): string | null {
  const url = (Constants.expoConfig?.extra as { indexBaseUrl?: string } | undefined)?.indexBaseUrl;
  return url && !url.includes('YOUR-') ? url.replace(/\/$/, '') : null;
}

const memory = new Map<GameKey, GameIndex>();

export interface LoadResult {
  index: GameIndex | null;
  /** Set when the index could not be refreshed; a cached copy may still be returned. */
  error?: string;
}

export async function loadIndex(game: GameKey): Promise<LoadResult> {
  const cached = memory.get(game);
  if (cached && Date.now() - Date.parse(cached.builtAt) < ONE_DAY_MS) return { index: cached };

  const file = new File(Paths.document, `index-${game}.json`);
  let local: GameIndex | null = null;
  if (file.exists) {
    try {
      local = JSON.parse(await file.text()) as GameIndex;
    } catch {
      local = null;
    }
  }
  const fresh = local && Date.now() - Date.parse(local.builtAt) < ONE_DAY_MS;
  if (local && fresh) {
    memory.set(game, local);
    return { index: local };
  }

  const base = indexBaseUrl();
  if (!base) {
    return { index: local, error: 'Set expo.extra.indexBaseUrl in app.json to your published index URL.' };
  }
  try {
    const res = await fetch(`${base}/${game}.json`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    const index = JSON.parse(text) as GameIndex;
    await file.write(text);
    memory.set(game, index);
    return { index };
  } catch (error) {
    if (local) memory.set(game, local);
    return { index: local, error: `Could not refresh ${game} prices: ${(error as Error).message}` };
  }
}

export async function loadCards(games: readonly GameKey[]): Promise<{ cards: CardRecord[]; errors: string[] }> {
  const results = await Promise.all(games.map(loadIndex));
  return {
    cards: results.flatMap((r) => r.index?.cards ?? []),
    errors: results.flatMap((r) => (r.error ? [r.error] : [])),
  };
}
