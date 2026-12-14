"use client";

import { useEffect } from "react";
import { savePlayersToHistory, type HistoryInput } from "@/lib/history";

/** Records compared players (with cached card art) so the homepage dropdown can show them. */
export default function HistoryRecorder({ players }: { players: HistoryInput[] }) {
  useEffect(() => {
    if (players.length) savePlayersToHistory(players);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}
