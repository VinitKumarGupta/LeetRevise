import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import express from 'express';
import db from '../db.js';
import leaderboard from './leaderboard.js';

jest.mock('../db.js', () => ({
  __esModule: true,
  default: { user: { findMany: jest.fn() } },
}));

let server: Server;

beforeAll(async () => {
  const app = express();
  app.use('/leaderboard', leaderboard);
  await new Promise<void>((resolve, reject) => {
    server = app.listen(0, '127.0.0.1', (error) => error ? reject(error) : resolve());
  });
});

afterAll(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  });
});

it('only exposes the LeetCode username for users who opted in and have a linked account', async () => {
  const findMany = db.user.findMany as jest.Mock;
  findMany.mockResolvedValue([
    { id: 'hidden', name: 'Hidden User', leetcodeUsername: 'private_handle', showLeaderboardUsername: false, solvedProblems: [] },
    { id: 'shared', name: 'Shared User', leetcodeUsername: 'shared_handle', showLeaderboardUsername: true, solvedProblems: [] },
    { id: 'unlinked', name: 'Unlinked User', leetcodeUsername: null, showLeaderboardUsername: true, solvedProblems: [] },
  ]);

  const { port } = server.address() as AddressInfo;
  const response = await fetch(`http://127.0.0.1:${port}/leaderboard`);
  expect(response.status).toBe(200);
  expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
    select: expect.objectContaining({ showLeaderboardUsername: true }),
  }));
  const body = await response.json();
  expect(body.entries).toMatchObject([
    { id: 'hidden', name: 'Hidden User', username: null },
    { id: 'shared', username: 'shared_handle' },
    { id: 'unlinked', username: null },
  ]);
  expect(JSON.stringify(body)).not.toContain('private_handle');
});
