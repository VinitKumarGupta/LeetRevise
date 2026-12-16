import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import express from 'express';
import jwt from 'jsonwebtoken';
import db from '../db.js';
import problemsRouter from './problems.js';

jest.mock('../db.js', () => ({
  __esModule: true,
  default: {
    user: { findUniqueOrThrow: jest.fn() },
    dailyFocus: {
      findUnique: jest.fn(),
      createMany: jest.fn(),
      findUniqueOrThrow: jest.fn(),
    },
    solvedProblem: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    reviewHistory: {
      create: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
    },
    problem: {
      update: jest.fn(),
    },
  },
}));

const userId = 'user-1';
const jwtSecret = process.env.JWT_SECRET || 'leetcode-revision-tracker-secret-key-12345!';
const headers = {
  Authorization: `Bearer ${jwt.sign({ id: userId, email: 'user@example.test' }, jwtSecret)}`,
  'Content-Type': 'application/json',
};

const solvedDb = db.solvedProblem as unknown as Record<string, jest.Mock>;
const historyDb = db.reviewHistory as unknown as Record<string, jest.Mock>;

let server: Server;
let baseUrl: string;

beforeAll(async () => {
  const app = express();
  app.use(express.json());
  app.use('/problems', problemsRouter);
  await new Promise<void>((resolve, reject) => {
    server = app.listen(0, '127.0.0.1', (error) => (error ? reject(error) : resolve()));
  });
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
});

beforeEach(() => {
  jest.clearAllMocks();
});

it('maps legacy single-field notes into Invariant when structured fields are empty', async () => {
  solvedDb.findFirst.mockResolvedValue({
    id: 'sp-1',
    userId,
    status: 'active',
    currentReviewStage: 1,
    nextReviewAt: new Date('2026-12-20T00:00:00Z'),
    noteTrigger: null,
    noteInvariant: null,
    noteEdgeCase: null,
    problem: {
      id: 'p-1',
      title: 'Longest Substring Without Repeating Characters',
      topics: 'Hash Table, String, Sliding Window',
      primaryPattern: null,
    },
    history: [{ id: 'h-1', result: 'effort', notes: 'Shrink left pointer on duplicate char', reviewedAt: new Date() }],
  });

  const res = await fetch(`${baseUrl}/problems/sp-1`, { headers });
  expect(res.status).toBe(200);
  const body = await res.json();
  expect(body.problem.primaryPattern).toBe('Sliding Window');
  expect(body.problem.structuredNotes).toEqual({
    trigger: '',
    invariant: 'Shrink left pointer on duplicate char',
    edgeCase: '',
    legacyMigrated: true,
  });
});

it('stores all three structured note fields on PATCH /problems/:id/notes', async () => {
  solvedDb.findFirst.mockResolvedValue({ id: 'sp-1', userId });
  solvedDb.update.mockResolvedValue({
    id: 'sp-1',
    noteTrigger: 'Contiguous subarray + unique constraint',
    noteInvariant: 'Window [l..r] holds distinct chars',
    noteEdgeCase: 'l = max(l, seen[ch] + 1)',
  });

  const res = await fetch(`${baseUrl}/problems/sp-1/notes`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({
      trigger: 'Contiguous subarray + unique constraint',
      invariant: 'Window [l..r] holds distinct chars',
      edgeCase: 'l = max(l, seen[ch] + 1)',
    }),
  });

  expect(res.status).toBe(200);
  expect(solvedDb.update).toHaveBeenCalledWith({
    where: { id: 'sp-1' },
    data: {
      noteTrigger: 'Contiguous subarray + unique constraint',
      noteInvariant: 'Window [l..r] holds distinct chars',
      noteEdgeCase: 'l = max(l, seen[ch] + 1)',
    },
  });
  const body = await res.json();
  expect(body.structuredNotes).toEqual({
    trigger: 'Contiguous subarray + unique constraint',
    invariant: 'Window [l..r] holds distinct chars',
    edgeCase: 'l = max(l, seen[ch] + 1)',
    legacyMigrated: false,
  });
});

it('graduates Day 60 Easy review as Mastered (status: completed)', async () => {
  solvedDb.findFirst.mockResolvedValue({
    id: 'sp-60',
    userId,
    status: 'active',
    currentReviewStage: 3,
  });
  solvedDb.update.mockImplementation(async ({ data }) => ({ id: 'sp-60', ...data }));
  historyDb.create.mockResolvedValue({ id: 'h-new', result: 'easy' });

  const res = await fetch(`${baseUrl}/problems/sp-60/review`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ result: 'easy' }),
  });

  expect(res.status).toBe(200);
  const body = await res.json();
  expect(body.mastered).toBe(true);
  expect(solvedDb.update).toHaveBeenCalledWith(
    expect.objectContaining({
      data: expect.objectContaining({
        status: 'completed',
        currentReviewStage: 3,
      }),
    }),
  );
});

it('freezes the unfiltered focus batch until midnight in the account timezone', async () => {
  const focus = db.dailyFocus as unknown as Record<string, jest.Mock>;
  const plans = new Map<string, { ids: string[] }>();
  const readPlan = ({ where }: { where: { userId_day: { userId: string; day: string } } }) => {
    expect(where.userId_day.userId).toBe(userId);
    return plans.get(where.userId_day.day) ?? null;
  };
  focus.findUnique.mockImplementation(readPlan);
  focus.findUniqueOrThrow.mockImplementation(readPlan);
  focus.createMany.mockImplementation(({ data: [row], skipDuplicates }) => {
    expect(skipDuplicates).toBe(true);
    if (!plans.has(row.day)) plans.set(row.day, row);
  });
  (db.user.findUniqueOrThrow as jest.Mock).mockResolvedValue({ timezone: 'Asia/Kolkata' });
  const items = [1, 2, 3, 4].map((n) => ({
    id: String(n), userId, status: 'active', isStarred: false, currentReviewStage: 1,
    solvedAt: new Date('2026-11-01'), nextReviewAt: new Date('2026-12-01'),
    problem: { topics: n === 4 ? 'Tree' : 'Array', primaryPattern: n === 4 ? 'Trees' : 'General' },
  }));
  solvedDb.findMany.mockResolvedValue(items);
  const queue = async (filter = '') => {
    const response = await fetch(baseUrl + '/problems/dashboard-queue' + filter, { headers });
    expect(response.status).toBe(200);
    return response.json();
  };
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'setTimeout', 'clearTimeout', 'performance', 'queueMicrotask'] });
  try {
    jest.setSystemTime(new Date('2026-12-16T18:29:00Z'));
    const first = await queue();
    expect(first.visibleItems).toHaveLength(3);
    const extra = first.catchUpItems[0];
    solvedDb.findMany.mockResolvedValue(items.filter(item => [first.visibleItems[1].id, extra.id].includes(item.id)));
    expect((await queue()).visibleItems).toEqual([first.visibleItems[1]]);
    solvedDb.findMany.mockResolvedValue(items.filter(item => item.id === extra.id));
    const finished = await queue('?pattern=' + encodeURIComponent(extra.primaryPattern));
    expect(finished.visibleItems).toEqual([]);
    expect(finished.catchUpItems).toEqual([extra]);
    expect((await queue()).visibleItems).toEqual([]);
    expect(focus.createMany).toHaveBeenCalledTimes(1);
    jest.setSystemTime(new Date('2026-12-16T18:30:00Z'));
    expect((await queue()).visibleItems).toHaveLength(1);
    expect([...plans.keys()]).toEqual(['2026-12-16', '2026-12-17']);
  } finally {
    jest.useRealTimers();
  }
});

it('merges existing notes, replaces them on review, and keeps cleared notes empty', async () => {
  const record = {
    id: 'sp-1', userId, status: 'active', currentReviewStage: 0, nextReviewAt: new Date(),
    problem: { topics: 'Array' }, history: [{ notes: 'older snapshot' }],
    noteTrigger: 'Trigger', noteInvariant: 'Rule', noteEdgeCase: 'Boundary',
  };
  solvedDb.findFirst.mockResolvedValue(record);
  solvedDb.update.mockImplementation(({ data }) => Object.assign(record, data));
  const url = baseUrl + '/problems/sp-1';
  const read = async () => (await (await fetch(url, { headers })).json()).problem.notes;
  expect(await read()).toBe('Trigger\n\nRule\n\nBoundary');
  const response = await fetch(url + '/review', {
    headers, method: 'POST', body: JSON.stringify({ result: 'easy', notes: 'One revised note' }),
  });
  expect(response.status).toBe(200);
  expect(await read()).toBe('One revised note');
  expect(historyDb.create).toHaveBeenCalledWith({ data: expect.objectContaining({ notes: 'One revised note' }) });
  expect((await fetch(url + '/notes', { headers, method: 'PATCH', body: JSON.stringify({ notes: '' }) })).status).toBe(200);
  expect(await read()).toBe('');
});
