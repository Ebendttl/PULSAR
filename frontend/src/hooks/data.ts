// React Query hooks over the on-chain read paths. Everything shown in the
// UI comes from here, so every number on screen is verifiable on chain.
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { graphql, grpc } from "../app/clients.ts";
import { emitPulse } from "../lib/pulse.ts";
import {
  getDrop,
  getProtocolStats,
  listCreatorCaps,
  listDrops,
  listMints,
  listPasses,
} from "../lib/queries.ts";

export const keys = {
  drops: ["drops"] as const,
  drop: (id: string) => ["drop", id] as const,
  protocol: ["protocol"] as const,
  mints: ["mints"] as const,
  passes: (owner: string) => ["passes", owner] as const,
  caps: (owner: string) => ["caps", owner] as const,
  health: ["health"] as const,
};

export function useDrops() {
  return useQuery({
    queryKey: keys.drops,
    queryFn: () => listDrops(graphql, grpc),
    refetchInterval: 20_000,
  });
}

export function useDrop(id: string | undefined) {
  return useQuery({
    queryKey: keys.drop(id ?? ""),
    queryFn: () => getDrop(grpc, id!),
    enabled: Boolean(id),
    refetchInterval: 6_000,
  });
}

export function useProtocolStats() {
  return useQuery({
    queryKey: keys.protocol,
    queryFn: () => getProtocolStats(grpc),
    refetchInterval: 15_000,
  });
}

/**
 * Recent mints across PULSAR, polled. Fires a pulse on the hero canvas for
 * each mint that appears after the first load.
 */
export function useMints() {
  const query = useQuery({
    queryKey: keys.mints,
    queryFn: () => listMints(graphql, 50),
    refetchInterval: 5_000,
  });
  const seen = useRef<Set<string> | null>(null);

  useEffect(() => {
    if (!query.data) return;
    if (seen.current === null) {
      seen.current = new Set(query.data.map((m) => m.passId));
      return;
    }
    const fresh = query.data.filter((m) => !seen.current!.has(m.passId));
    fresh.forEach((m, i) => {
      seen.current!.add(m.passId);
      window.setTimeout(() => emitPulse({ tone: "signal", strength: 1 }), i * 350);
    });
  }, [query.data]);

  return query;
}

export function usePasses(owner: string | undefined) {
  return useQuery({
    queryKey: keys.passes(owner ?? ""),
    queryFn: () => listPasses(grpc, owner!),
    enabled: Boolean(owner),
  });
}

export function useCreatorCaps(owner: string | undefined) {
  return useQuery({
    queryKey: keys.caps(owner ?? ""),
    queryFn: () => listCreatorCaps(grpc, owner!),
    enabled: Boolean(owner),
  });
}

export interface Health {
  sponsorship: boolean;
}

export function useHealth() {
  return useQuery({
    queryKey: keys.health,
    queryFn: async (): Promise<Health> => {
      const response = await fetch("/api/health");
      if (!response.ok) return { sponsorship: false };
      return response.json();
    },
    staleTime: 5 * 60_000,
    retry: false,
  });
}

/** Re-renders every `intervalMs` with the current time, for countdowns. */
export function useNow(intervalMs = 1_000): number {
  const query = useQuery({
    queryKey: ["now", intervalMs],
    queryFn: () => Date.now(),
    refetchInterval: intervalMs,
    staleTime: 0,
  });
  return query.data ?? Date.now();
}
