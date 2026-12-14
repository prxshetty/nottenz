"use client";

import { useEffect } from "react";
import { savePlayersToHistory } from "@/lib/history";

/** Records compared players into local history so the homepage can suggest them. */
export default function HistoryRecorder({ labels }: { labels: string[] }) {
  useEffect(() => {
    if (labels.length) savePlayersToHistory(labels);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}
