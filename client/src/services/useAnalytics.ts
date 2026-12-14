import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext.js';
import api from './api.js';

export interface WeeklyGoalSummary {
  pacePreset: 'steady' | 'balanced' | 'push' | 'custom';
  weeklyNewCount: number;
  weeklyReviewCount: number;
  weeklyNewTarget: number;
  weeklyReviewTarget: number;
  weeklyRestDays: number;
  restDaysUsed: number;
  restDaysRemaining: number;
  activeDaysThisWeek: number;
  weekStart: string;
  weekEnd: string;
  onTrack: boolean;
}

export interface AnalyticsData {
  summary: {
    streak: number;
    maxStreak: number;
    completionRate: number;
    completedCount: number;
    totalSolved: number;
    dueCount: number;
    todaySolvedCount: number;
    todayRevisedCount: number;
  };
  weeklyGoal: WeeklyGoalSummary;
  difficulty: { easy: number; medium: number; hard: number };
  lastSync: { success: boolean; syncedAt: string; newProblemsCount: number } | null;
  solvedPerWeek: { weekStart: string; weekRange: string; count: number }[];
  latestProblems: { id: string; title: string; difficulty: string; primaryPattern?: string; solvedAt: string }[];
  mostForgottenTopics: { topic: string; forgotRate: number; forgotCount: number; totalCount: number }[];
}

export function useAnalytics() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['analytics', user?.id, user?.timezone, user?.weeklyNewTarget, user?.weeklyReviewTarget, user?.weeklyRestDays],
    queryFn: async ({ signal }) => (await api.get<AnalyticsData>('/analytics', { signal })).data,
    enabled: Boolean(user),
    refetchInterval: 30_000,
  });
}
