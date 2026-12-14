const PATTERN_PRIORITY_RULES: Array<{ pattern: string; matchers: string[] }> = [
  { pattern: 'Sliding Window', matchers: ['sliding window'] },
  { pattern: 'Two Pointers', matchers: ['two pointers'] },
  { pattern: 'Monotonic Stack', matchers: ['monotonic stack', 'monotonic queue'] },
  { pattern: 'Binary Search', matchers: ['binary search'] },
  { pattern: 'Backtracking', matchers: ['backtracking'] },
  { pattern: 'DP', matchers: ['dynamic programming', 'dp', 'memoization'] },
  {
    pattern: 'Graphs',
    matchers: [
      'graph',
      'graphs',
      'topological sort',
      'union find',
      'shortest path',
      'minimum spanning tree',
      'eulerian circuit',
      'strongly connected component',
    ],
  },
  {
    pattern: 'Trees',
    matchers: ['tree', 'trees', 'binary tree', 'binary search tree', 'trie', 'segment tree', 'binary indexed tree'],
  },
  { pattern: 'Graphs', matchers: ['breadth-first search', 'depth-first search', 'bfs', 'dfs'] },
  { pattern: 'Heaps', matchers: ['heap (priority queue)', 'heap', 'priority queue'] },
  { pattern: 'Greedy', matchers: ['greedy'] },
  { pattern: 'Intervals', matchers: ['intervals', 'line sweep'] },
  { pattern: 'Linked List', matchers: ['linked list', 'doubly-linked list'] },
  { pattern: 'Stack & Queue', matchers: ['stack', 'queue'] },
  { pattern: 'Bit Manipulation', matchers: ['bit manipulation', 'bitmask'] },
  { pattern: 'Math & Geometry', matchers: ['math', 'geometry', 'number theory', 'combinatorics'] },
  { pattern: 'Hash Table', matchers: ['hash table', 'hash function'] },
  { pattern: 'Arrays & Strings', matchers: ['array', 'string', 'matrix', 'prefix sum', 'sorting', 'simulation'] },
];

export const COMMON_PATTERNS = [
  'Sliding Window',
  'Two Pointers',
  'Monotonic Stack',
  'Binary Search',
  'DP',
  'Graphs',
  'Trees',
  'Backtracking',
  'Heaps',
  'Greedy',
  'Intervals',
  'Linked List',
  'Stack & Queue',
  'Bit Manipulation',
  'Hash Table',
  'Arrays & Strings',
] as const;

/**
 * Resolves a canonical primary pattern tag for a problem from an explicit tag or LeetCode's topic list.
 * Prioritizes specific algorithmic patterns (e.g. Sliding Window, DP, Graphs) over generic tags (Array, String).
 */
export function resolvePrimaryPattern(topics: string | null | undefined, explicitPattern?: string | null): string {
  const trimmedExplicit = explicitPattern?.trim();
  if (trimmedExplicit) {
    return trimmedExplicit;
  }

  const topicList = (topics || '')
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);

  if (topicList.length === 0) {
    return 'General';
  }

  const normalizedTopics = topicList.map((t) => t.toLowerCase());

  // Special check: if BFS/DFS appears alongside Tree, prefer Trees over Graphs
  const hasTreeTag = normalizedTopics.some((t) =>
    ['tree', 'trees', 'binary tree', 'binary search tree', 'trie'].includes(t)
  );

  for (const rule of PATTERN_PRIORITY_RULES) {
    if (
      rule.pattern === 'Graphs' &&
      hasTreeTag &&
      rule.matchers.every((m) => ['breadth-first search', 'depth-first search', 'bfs', 'dfs'].includes(m))
    ) {
      continue;
    }

    if (normalizedTopics.some((topic) => rule.matchers.includes(topic))) {
      return rule.pattern;
    }
  }

  return topicList[0];
}

export interface PatternGroup<T> {
  pattern: string;
  items: T[];
}

/**
 * Groups an ordered list of items by their resolved primaryPattern,
 * preserving the order in which each pattern first appears.
 */
export function groupByPattern<T extends { primaryPattern?: string; problem?: { topics?: string; primaryPattern?: string | null } }>(
  items: T[]
): PatternGroup<T>[] {
  const groups = new Map<string, T[]>();

  for (const item of items) {
    const pattern =
      item.primaryPattern ||
      resolvePrimaryPattern(item.problem?.topics, item.problem?.primaryPattern);
    const existing = groups.get(pattern);
    if (existing) {
      existing.push(item);
    } else {
      groups.set(pattern, [item]);
    }
  }

  return Array.from(groups.entries()).map(([pattern, groupItems]) => ({
    pattern,
    items: groupItems,
  }));
}
