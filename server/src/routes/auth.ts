import { Router, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import db from '../db.js';
import { authenticateToken, AuthenticatedRequest } from '../middleware/auth.js';
import { PACE_PRESETS, PacePreset } from '../utils/weeklyGoal.js';

const router = Router();
const JWT_SECRET = process.env.JWT_SECRET || 'leetcode-revision-tracker-secret-key-12345!';

const registerSchema = z.object({
  name: z.string().min(1, 'Name is required'),
  email: z.string().email('Invalid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

const loginSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(1, 'Password is required'),
});

const profileUpdateSchema = z.object({
  name: z.string().min(1).optional(),
  leetcodeUsername: z.string().nullable().optional(),
  timezone: z.string().optional(),
  reminderTime: z.string().regex(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/, 'Time must be in HH:MM format').optional(),
  revisionEmailsPaused: z.boolean().optional(),
  showLeaderboardUsername: z.boolean().optional(),
  pacePreset: z.enum(['steady', 'balanced', 'push', 'custom']).optional(),
  weeklyNewTarget: z.number().int().min(1).max(100).optional(),
  weeklyReviewTarget: z.number().int().min(1).max(100).optional(),
  weeklyRestDays: z.number().int().min(1).max(2).optional(),
});

const userProfileSelect = {
  id: true,
  name: true,
  email: true,
  leetcodeUsername: true,
  timezone: true,
  reminderTime: true,
  revisionEmailsPaused: true,
  showLeaderboardUsername: true,
  pacePreset: true,
  weeklyNewTarget: true,
  weeklyReviewTarget: true,
  weeklyRestDays: true,
};

function formatUserResponse(user: any) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    leetcodeUsername: user.leetcodeUsername,
    timezone: user.timezone,
    reminderTime: user.reminderTime,
    revisionEmailsPaused: user.revisionEmailsPaused,
    showLeaderboardUsername: user.showLeaderboardUsername,
    pacePreset: user.pacePreset ?? 'balanced',
    weeklyNewTarget: user.weeklyNewTarget ?? 10,
    weeklyReviewTarget: user.weeklyReviewTarget ?? 10,
    weeklyRestDays: user.weeklyRestDays ?? 2,
  };
}

// Helper to sign JWT and set cookie
function sendTokenResponse(user: { id: string; email: string }, res: Response) {
  const token = jwt.sign({ id: user.id, email: user.email }, JWT_SECRET, {
    expiresIn: '7d',
  });

  const cookieOptions = {
    httpOnly: true,
    expires: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days
    secure: process.env.NODE_ENV === 'production',
    sameSite: process.env.NODE_ENV === 'production' ? ('none' as const) : ('lax' as const),
  };

  res.cookie('token', token, cookieOptions);
  return token;
}

// REGISTER
router.post('/register', async (req, res) => {
  try {
    const { name, email, password } = registerSchema.parse(req.body);

    const existingUser = await db.user.findUnique({ where: { email } });
    if (existingUser) {
      return res.status(400).json({ message: 'Email already in use' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await db.user.create({
      data: {
        name,
        email,
        passwordHash,
      },
    });

    const token = sendTokenResponse(user, res);

    return res.status(201).json({
      token,
      user: formatUserResponse(user),
    });
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: error.errors[0].message });
    }
    console.error('Registration error:', error);
    return res.status(500).json({ message: 'Internal server error' });
  }
});

// LOGIN
router.post('/login', async (req, res) => {
  try {
    const { email, password } = loginSchema.parse(req.body);

    const user = await db.user.findUnique({ where: { email } });
    if (!user) {
      return res.status(400).json({ message: 'Invalid email or password' });
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      return res.status(400).json({ message: 'Invalid email or password' });
    }

    const token = sendTokenResponse(user, res);

    return res.json({
      token,
      user: formatUserResponse(user),
    });
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: error.errors[0].message });
    }
    console.error('Login error:', error);
    return res.status(500).json({ message: 'Internal server error' });
  }
});

// LOGOUT
router.post('/logout', (req, res) => {
  res.clearCookie('token', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
  });
  return res.json({ message: 'Successfully logged out' });
});

// GET CURRENT USER PROFILE
router.get('/me', authenticateToken, async (req: AuthenticatedRequest, res) => {
  try {
    const user = await db.user.findUnique({
      where: { id: req.user?.id },
      select: {
        ...userProfileSelect,
        createdAt: true,
      },
    });

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    return res.json({ user: formatUserResponse(user) });
  } catch (error) {
    console.error('Get profile error:', error);
    return res.status(500).json({ message: 'Internal server error' });
  }
});

// UPDATE PROFILE
router.patch('/profile', authenticateToken, async (req: AuthenticatedRequest, res) => {
  try {
    const parsed = profileUpdateSchema.parse(req.body);
    const updateData: Record<string, any> = { ...parsed };

    if (parsed.pacePreset && parsed.pacePreset !== 'custom') {
      const preset = PACE_PRESETS[parsed.pacePreset as Exclude<PacePreset, 'custom'>];
      updateData.weeklyNewTarget = parsed.weeklyNewTarget ?? preset.weeklyNewTarget;
      updateData.weeklyReviewTarget = parsed.weeklyReviewTarget ?? preset.weeklyReviewTarget;
      updateData.weeklyRestDays = parsed.weeklyRestDays ?? preset.weeklyRestDays;
    }

    const user = await db.user.update({
      where: { id: req.user?.id },
      data: updateData,
      select: userProfileSelect,
    });

    return res.json({ user: formatUserResponse(user) });
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: error.errors[0].message });
    }
    console.error('Update profile error:', error);
    return res.status(500).json({ message: 'Internal server error' });
  }
});

export default router;
