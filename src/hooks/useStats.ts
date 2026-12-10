import { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api';
import type { CompletionSeriesPoint, StatsSummary, TimeStatsBreakdown } from '../lib/types';

export interface StatsErrors {
  summary: unknown;
  completions: unknown;
  timeStats: unknown;
}

const EMPTY_ERRORS: StatsErrors = {
  summary: null,
  completions: null,
  timeStats: null,
};

export function useStats(
  range: '7d' | '30d' | '90d' = '7d',
  timeGroupBy: 'list' | 'tag' | 'day' = 'list'
) {
  const [summary, setSummary] = useState<StatsSummary | null>(null);
  const [completions, setCompletions] = useState<CompletionSeriesPoint[]>([]);
  const [timeStats, setTimeStats] = useState<TimeStatsBreakdown | null>(null);
  const [errors, setErrors] = useState<StatsErrors>(EMPTY_ERRORS);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setLoading(true);
    setErrors(EMPTY_ERRORS);

    const [summaryRes, completionsRes, timeRes] = await Promise.allSettled([
      api.getStatsSummary(),
      api.getStatsCompletions(range, 'day'),
      api.getStatsTime(timeGroupBy),
    ]);

    const nextErrors: StatsErrors = { ...EMPTY_ERRORS };

    if (summaryRes.status === 'fulfilled') {
      setSummary(summaryRes.value);
    } else {
      setSummary(null);
      nextErrors.summary = summaryRes.reason;
    }

    if (completionsRes.status === 'fulfilled') {
      setCompletions(completionsRes.value);
    } else {
      setCompletions([]);
      nextErrors.completions = completionsRes.reason;
    }

    if (timeRes.status === 'fulfilled') {
      setTimeStats(timeRes.value);
    } else {
      setTimeStats(null);
      nextErrors.timeStats = timeRes.reason;
    }

    setErrors(nextErrors);
    setLoading(false);
  }, [range, timeGroupBy]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return { summary, completions, timeStats, errors, loading, refresh };
}
