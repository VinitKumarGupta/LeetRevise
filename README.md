# LeetRevise

**Remember what you solve on LeetCode.**

LeetRevise is a spaced repetition app for coding interview practice. Import solved problems, see what’s due, and revisit problems on a schedule that adapts to how well you remember them.

[Open LeetRevise](https://leetcode-revision-tracker.vercel.app)

![LeetRevise dashboard with sample data showing weekly goals, three focus reviews, and two optional catch-up problems](screenshots/dashboard.png)

## How it works

1. **Import your solves.** Link your public LeetCode profile and use **Sync Now** to import up to six new accepted problems per sync. You can also add a problem by URL or slug.
2. **Work through Today’s Focus Queue.** LeetRevise picks up to three due problems each day. It starts with your highest-priority review, then picks the top review from each new pattern until the queue is full. If fewer patterns are available, it fills the remaining spots in priority order. As you finish them, the list gets shorter. It refreshes the next day in your timezone. Extra reviews stay in **Catch-up** if you want more practice.
3. **Log how it went.** Review intervals follow **3 → 10 → 28 → 60 days**. Easy advances one step, Effortful repeats it, and Forgotten moves back one step. An easy recall at the final step marks the problem as mastered. Skip postpones it until tomorrow.

Topic tags stay hidden so you can recall the approach yourself. Open the pattern filter for targeted practice, and keep your notes and review history with each problem.

## Track your progress

- **Weekly goals and streaks.** Set targets for new solves and reviews with one or two rest days. The default Balanced pace includes 10 new problems, 10 reviews, and two rest days per week.
- **Practice analytics.** See weekly solve activity, difficulty breakdown, and topics you’ve had trouble recalling.
- **Email reminders.** Choose when to receive your daily digest. Use **Pause Revision** on the dashboard to pause emails while keeping your queue available.
- **Community leaderboard.** Compare scores, solves, and streaks by week, month, or all time. Choose whether to show your LeetCode username in Settings.

## Contributing

Bug reports, feature suggestions, and pull requests are welcome. For a bug report, include the page, steps to reproduce it, and what you expected to happen. [Open an issue](https://github.com/VinitKumarGupta/LeetRevise/issues).

## License

The repository is licensed under the [MIT License](LICENSE).
