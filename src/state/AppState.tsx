// App-wide state: free scan allowance, Show Mode session, collection and the
// most recent scan result. Persisted with AsyncStorage where it should survive
// a restart.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { bestPrice, type CardRecord, type GameKey } from '../data/types';
import type { Match } from '../recognition/search';

export const FREE_SCANS_PER_DAY = 5;

export type Plan = 'free' | 'daypass' | 'collector' | 'dealer' | 'founder';

export interface SessionScan {
  card: CardRecord;
  price: number | null;
  at: number;
}

export interface Session {
  startedAt: number;
  scans: SessionScan[];
}

interface Persisted {
  plan: Plan;
  dayPassUntil: number | null;
  scanDay: string;
  scansUsedToday: number;
  collection: CardRecord[];
  games: GameKey[];
  onboarded: boolean;
  reduceMotion: boolean;
}

const STORAGE_KEY = 'card-scanner/state/v1';
const today = () => new Date().toISOString().slice(0, 10);

const initial: Persisted = {
  plan: 'free',
  dayPassUntil: null,
  scanDay: today(),
  scansUsedToday: 0,
  collection: [],
  games: ['pokemon', 'magic', 'riftbound'],
  onboarded: false,
  reduceMotion: false,
};

interface AppState extends Persisted {
  ready: boolean;
  unlimited: boolean;
  freeScansLeft: number;
  session: Session | null;
  lastMatches: Match[];
  /** Spends one scan if the user is on the free plan. Returns false when none are left. */
  spendScan: () => boolean;
  setLastMatches: (matches: Match[]) => void;
  addToCollection: (card: CardRecord) => void;
  startSession: () => void;
  endSession: () => void;
  logToSession: (card: CardRecord) => void;
  /** The user picked a different printing on the reveal screen: fix the Show Mode log to match. */
  correctLastScan: (card: CardRecord) => void;
  buyDayPass: () => void;
  setPlan: (plan: Plan) => void;
  update: (patch: Partial<Persisted>) => void;
}

const Context = createContext<AppState | null>(null);

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<Persisted>(initial);
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [lastMatches, setLastMatches] = useState<Match[]>([]);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (raw) setData({ ...initial, ...(JSON.parse(raw) as Partial<Persisted>) });
      })
      .finally(() => setReady(true));
  }, []);

  const update = useCallback((patch: Partial<Persisted>) => {
    setData((prev) => {
      const next = { ...prev, ...patch };
      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  // New day, fresh free scans.
  const scansUsedToday = data.scanDay === today() ? data.scansUsedToday : 0;
  const dayPassActive = data.dayPassUntil != null && data.dayPassUntil > Date.now();
  const unlimited = data.plan !== 'free' || dayPassActive;
  const freeScansLeft = Math.max(0, FREE_SCANS_PER_DAY - scansUsedToday);

  const spendScan = useCallback(() => {
    if (unlimited) return true;
    if (freeScansLeft <= 0) return false;
    update({ scanDay: today(), scansUsedToday: scansUsedToday + 1 });
    return true;
  }, [unlimited, freeScansLeft, scansUsedToday, update]);

  const value = useMemo<AppState>(
    () => ({
      ...data,
      ready,
      unlimited,
      freeScansLeft,
      session,
      lastMatches,
      spendScan,
      setLastMatches,
      addToCollection: (card) => {
        if (data.collection.some((c) => c.id === card.id)) return;
        update({ collection: [card, ...data.collection] });
      },
      startSession: () => setSession({ startedAt: Date.now(), scans: [] }),
      endSession: () => setSession(null),
      logToSession: (card) =>
        setSession((s) => (s ? { ...s, scans: [{ card, price: bestPrice(card), at: Date.now() }, ...s.scans] } : s)),
      correctLastScan: (card) =>
        setSession((s) => {
          if (!s || !s.scans.length) return s;
          const [last, ...rest] = s.scans;
          return { ...s, scans: [{ ...last, card, price: bestPrice(card) }, ...rest] };
        }),
      // Payments are not wired up yet: these only flip local state so the
      // flow can be tried. Replace with your store / web checkout integration.
      buyDayPass: () => update({ dayPassUntil: Date.now() + 24 * 60 * 60 * 1000 }),
      setPlan: (plan) => update({ plan }),
      update,
    }),
    [data, ready, unlimited, freeScansLeft, session, lastMatches, spendScan, update],
  );

  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useAppState(): AppState {
  const ctx = useContext(Context);
  if (!ctx) throw new Error('useAppState must be used inside AppStateProvider');
  return ctx;
}
