import { Router, Response } from 'express';
import db from '../db.js';
import { authenticateTokenOptional, AuthenticatedRequest } from '../middleware/auth.js';
import { calculateWeeklyStreak, PacePreset } from '../utils/weeklyGoal.js';

const router = Router();

export interface LeaderboardUser {
  id: string;
  name: string;
  username: string | null;
  initials: string;
  score: number;
  solvedCount: number;
  streak: number;
  reviewCount: number;
  completedCount: number;
  rank: number;
  isCurrentUser: boolean;
}

// Points Logic:
// 1. Solved Problem: 10 points
// 2. Mastered / Completed Problem (all review stages): 20 bonus points
// 3. Spaced Review Logged: 5 points
// 4. Active Streak Day: 10 points
export function calculateUserScore(
  solvedCount: number,
  completedCount: number,
  reviewCount: number,
  streakDays: number
): number {
  return (solvedCount * 10) + (completedCount * 20) + (reviewCount * 5) + (streakDays * 10);
}

// Extract initials from name
function getInitials(name: string): string {
  if (!name) return 'U';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

// GET /api/leaderboard - Real database users only
router.get('/', authenticateTokenOptional, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const timeframe = (req.query.timeframe as string) || 'all-time';
    const sortBy = (req.query.sortBy as string) || 'score';
    const currentUserId = req.user?.id;

    let filterDate: Date | null = null;
    if (timeframe === 'week') {
      filterDate = new Date();
      filterDate.setDate(filterDate.getDate() - 7);
    } else if (timeframe === 'month') {
      filterDate = new Date();
      filterDate.setDate(filterDate.getDate() - 30);
    }

    // Query real users from database
    const dbUsers = await db.user.findMany({
      select: {
        id: true,
        name: true,
        leetcodeUsername: true,
        showLeaderboardUsername: true,
        timezone: true,
        pacePreset: true,
        weeklyNewTarget: true,
        weeklyReviewTarget: true,
        weeklyRestDays: true,
        createdAt: true,
        solvedProblems: {
          select: {
            id: true,
            status: true,
            currentReviewStage: true,
            solvedAt: true,
            history: {
              select: {
                id: true,
                reviewedAt: true,
                result: true,
              },
            },
          },
        },
      },
    });

    const now = new Date();
    const entries = dbUsers.map((user) => {
      // Filter solved problems by timeframe if requested
      const userSolved = filterDate
        ? user.solvedProblems.filter((p) => new Date(p.solvedAt) >= filterDate!)
        : user.solvedProblems;

      const allReviews = user.solvedProblems.flatMap((p) => p.history);
      const timeframeReviews = filterDate
        ? allReviews.filter((r) => new Date(r.reviewedAt) >= filterDate!)
        : allReviews;

      // Weekly-budget-aware streak (falls back gracefully when user fields aren't selected in tests)
      const { currentStreak: streak } = calculateWeeklyStreak(
        user.solvedProblems,
        user.timezone ?? 'UTC',
        now,
        {
          pacePreset: (user.pacePreset as PacePreset) ?? 'balanced',
          weeklyNewTarget: user.weeklyNewTarget ?? 10,
          weeklyReviewTarget: user.weeklyReviewTarget ?? 10,
          weeklyRestDays: user.weeklyRestDays ?? 2,
        }
      );

      const solvedCount = userSolved.length;
      const completedCount = userSolved.filter(
        (p) => p.status === 'completed' || p.currentReviewStage >= 5
      ).length;
      const reviewCount = timeframeReviews.filter((r) => r.result !== 'skipped').length;

      // Transparent scoring formula
      const score = calculateUserScore(solvedCount, completedCount, reviewCount, streak);

      return {
        id: user.id,
        name: user.name,
        username: user.showLeaderboardUsername ? user.leetcodeUsername : null,
        initials: getInitials(user.name),
        score,
        solvedCount,
        streak,
        reviewCount,
        completedCount,
        rank: 0,
        isCurrentUser: currentUserId === user.id,
      };
    });

    // Sort entries based on requested criteria
    entries.sort((a, b) => {
      if (sortBy === 'solved') {
        if (b.solvedCount !== a.solvedCount) return b.solvedCount - a.solvedCount;
        return b.score - a.score;
      }
      if (sortBy === 'streak') {
        if (b.streak !== a.streak) return b.streak - a.streak;
        return b.score - a.score;
      }
      // default: score
      if (b.score !== a.score) return b.score - a.score;
      return b.solvedCount - a.solvedCount;
    });

    // Assign sequential ranks (1, 2, 3...)
    const rankedEntries = entries.map((entry, index) => ({
      ...entry,
      rank: index + 1,
    }));

    return res.set('Cache-Control', 'private, no-store').json({
      entries: rankedEntries,
      scoringModel: {
        solvedProblem: 10,
        completedProblem: 20,
        reviewLogged: 5,
        streakDay: 10,
        description: 'Score = (Solved × 10) + (Completed × 20) + (Reviews × 5) + (Streak × 10)',
      },
    });
  } catch (error: any) {
    console.error('Fetch leaderboard error:', error);
    return res.status(500).json({ message: 'Failed to fetch leaderboard' });
  }
});

export default router;
