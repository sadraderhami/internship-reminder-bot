# Internship Reminder Bot

A Telegram bot that reads research internship deadlines from a Google Docs tracker. It sends scheduled reminders to subscribers and configured groups and answers deadline queries on demand.

## What it does

- Posts reminders in the final week, the day before, and on the listed deadline date. Each message shows the days remaining.
- Lets users subscribe or unsubscribe in private chat. Group administrators can pause or resume reminders in configured groups.
- Lists the next ten upcoming fixed deadlines with `/deadlines`.
- Records successful sends by destination, program, deadline, and reminder stage to prevent repeats on subsequent runs.
- Supports scheduled polling and an optional Telegram webhook for on-demand command delivery.

## Get started

1. Create a Telegram bot with [BotFather](https://t.me/BotFather).
2. Build a Google Doc using the [fictional tracker example](examples/tracker.md).
3. Copy [`InternshipBot.gs`](InternshipBot.gs) into a Google Apps Script project and follow the [setup and troubleshooting guide](Setup.md).

## How it works

An Apps Script time trigger reads the tracker and sends due messages through the Telegram Bot API. The command handler accepts updates from a five-minute poll or a webhook. Script Properties store deployment settings, subscriptions, and reminder state. The default schedule is around 9 a.m. in the `Asia/Tehran` time zone. Both the hour and time zone are defined at the top of the script.

Dates are treated as calendar days in the configured time zone. Use the tracker to record exact submission cutoff times separately. See the [example tracker and sample responses](examples/tracker.md) for the table format and expected output.

Store the Telegram token in Script Properties. Limit access to the Apps Script project to trusted editors. Automatically subscribed private chats receive program names and dates. Manually configured chats also receive application status, call status, and a link to the tracker.

## License

[MIT](LICENSE)
