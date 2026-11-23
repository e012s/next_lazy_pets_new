"use client";

import { useEffect, useSyncExternalStore } from "react";
import { useSession } from "@/context/SessionContext";
import { retrieveThirdPartyWallet } from "@/service/wallet/walletApi";

/** Re-use a wallet fetched within this window instead of calling the API again. */
const FRESH_MS = 10_000;

const EMPTY = {
  data: null,
  loading: false,
  error: "",
  fetchedAt: 0,
  moreLoading: false,
  moreError: "",
};

let state = EMPTY;
let inflight = null;
let moreInflight = null;
let generation = 0;
const listeners = new Set();

function setState(patch) {
  state = { ...state, ...patch };
  for (const listener of listeners) listener();
}

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const getSnapshot = () => state;
const getServerSnapshot = () => EMPTY;

/**
 * Loads wallet summary + first page of records. Shares the in-flight request;
 * `force` starts a fresh request (older in-flight results are ignored).
 */
export function loadWallet({ force = false } = {}) {
  if (!force) {
    if (inflight) return inflight;
    if (state.data && Date.now() - state.fetchedAt < FRESH_MS) return Promise.resolve(state.data);
  }
  const current = ++generation;
  moreInflight = null;
  setState({ loading: true, error: "", moreLoading: false, moreError: "" });
  const request = retrieveThirdPartyWallet({ page: 1 }).then((res) => {
    if (current !== generation) return state.data;
    if (res.ok) {
      const data = { ...res.data };
      delete data.clientToken;
      setState({ data, loading: false, error: "", fetchedAt: Date.now() });
      return data;
    }
    setState({ loading: false, error: res.message });
    return state.data;
  });
  inflight = request;
  request.finally(() => {
    if (inflight === request) inflight = null;
  });
  return request;
}

/** Next page of records (flat `current_page` / `last_page`), appended to the shared list. */
export function loadMoreWallet() {
  const data = state.data;
  if (moreInflight) return moreInflight;
  if (!data || data.currentPage >= data.lastPage) return Promise.resolve();
  const current = generation;
  setState({ moreLoading: true, moreError: "" });
  const request = retrieveThirdPartyWallet({ page: data.currentPage + 1 }).then((res) => {
    if (current !== generation || !state.data) return;
    if (!res.ok) {
      setState({ moreLoading: false, moreError: res.message });
      return;
    }
    const seen = new Set(state.data.records.map((row) => row.id));
    setState({
      moreLoading: false,
      data: {
        ...state.data,
        records: [...state.data.records, ...res.data.records.filter((row) => !seen.has(row.id))],
        currentPage: res.data.currentPage,
        lastPage: res.data.lastPage,
        total: res.data.total,
      },
    });
  });
  moreInflight = request;
  request.finally(() => {
    if (moreInflight === request) moreInflight = null;
  });
  return request;
}

/** Update the numbers shown everywhere (e.g. from a top-up or client-token response). */
export function applyWalletNumbers({ available, hold, balance, topUpOptions }) {
  if (!state.data) return;
  setState({
    data: {
      ...state.data,
      available,
      hold,
      balance,
      ...(topUpOptions?.length ? { topUpOptions } : null),
    },
  });
}

export function resetWalletCache() {
  generation += 1;
  inflight = null;
  moreInflight = null;
  setState(EMPTY);
}

/** Wallet state shared by every screen; fetches once the user is signed in. */
export function useWallet({ auto = true } = {}) {
  const session = useSession();
  const authenticated = session?.authenticated === true;
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  useEffect(() => {
    if (auto && authenticated) loadWallet();
  }, [auto, authenticated]);

  return snapshot;
}
