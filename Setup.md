# Set up the internship reminder bot

The bot reads the **Application Tracker** table in a Google Doc you configure. Updates to application statuses and deadlines take effect on the next run.

## Enable self-service subscriptions

1. Create a bot with `@BotFather` in Telegram if you do not already have one.
2. Create a Google Doc using the [example tracker](examples/tracker.md). Insert a Google Docs table with the four header fields shown there.
3. Sign in to [Google Apps Script](https://script.google.com/home) with an account that can read the tracker. Paste [`InternshipBot.gs`](InternshipBot.gs) into `Code.gs` and save.
4. Under **Project Settings → Script Properties**, set `TELEGRAM_BOT_TOKEN` to your BotFather token and `TRACKER_DOC_URL` to the Google Docs URL. In a script bound directly to the tracker, `TRACKER_DOC_URL` is optional.
5. Run `checkTrackerAccess` to verify the table, then run `installDailyReminder` once. In **Triggers**, verify that both `syncTelegramSubscriptions` and `sendInternshipReminders` appear.
6. Share the bot's Telegram link. Each person opens the bot, taps **Start**, and sends `/internship_setup` in private chat. The bot checks for commands about every five minutes and sends a confirmation. Subscribers receive reminders on the normal schedule. They can send `/stop` to unsubscribe.

To test immediately after sending the command, run `syncTelegramSubscriptions` from the editor and check for the confirmation in Telegram. Then run `sendTestMessage` if you want to test delivery to all current destinations.

## Telegram commands

- `/start` shows how to subscribe.
- `/help` lists the available commands.
- `/internship_setup` subscribes the current private chat.
- `/deadlines` shows up to ten upcoming fixed deadlines in date order.
- `/status` shows whether reminders are on for this chat.
- `/stop` unsubscribes the current private chat.

The installer registers separate command lists for private chats and groups. For an already scheduled project, save the latest code and run `installBotCommands` to update just the menu. The next subscription sync handles the new commands.

## Get immediate command replies

With the default five-minute check, commands can wait until the next scheduled run. To let Telegram deliver each command as it arrives, set up a webhook:

1. Save the latest script. In Apps Script, choose **Deploy → New deployment → Web app**. Set **Execute as** to **Me** and **Who has access** to **Anyone**. Authorize and deploy, then copy the web app URL ending in `/exec`.
2. In **Project Settings → Script Properties**, save that URL as `TELEGRAM_WEB_APP_URL`. Run `installInstantCommands`. The script generates a separate secret for the webhook automatically.
3. Send a fresh `/help` in Telegram. If you get no reply, run `checkInstantCommands` and inspect the execution log for the delivery error.
4. After future code changes, open **Deploy → Manage deployments**, edit the web app deployment, select **New version**, and deploy. The same URL stays linked to Telegram.

The daily reminder schedule is separate. To switch back to the five-minute command check, run `useScheduledCommands` and verify that `syncTelegramSubscriptions` still has a trigger.

## Optional manually configured destinations

`TELEGRAM_CHAT_ID` is optional for automatic subscriptions. Use it for a group or another destination you configure manually. Manually configured destinations receive the application status and tracker link as part of each reminder. Automatically subscribed recipients receive the program name and deadline.

For a group, add the bot with permission to send messages and send `/internship_setup@YourBotUsername` in the group, using the actual bot username. If using the webhook, deploy the current version before sending the group command. Run `findChatIds`, copy the negative number printed next to the group name, and save it in **Script Properties** as `TELEGRAM_CHAT_ID`. If the property already has another chat ID, append the group ID with a comma, for example `123456789,-1001234567890`.

### Commands in a group

Send `/help@YourBotUsername`, `/deadlines@YourBotUsername`, or `/status@YourBotUsername` in the group. Replace `YourBotUsername` with the bot's username. Once the group is configured in `TELEGRAM_CHAT_ID`, a group administrator can send `/stop@YourBotUsername` to pause reminders or `/internship_setup@YourBotUsername` to resume them. Send these commands from a visible administrator account.

For webhook deployments, deploy a new version after saving the updated script. Run `installBotCommands` to add the group commands to Telegram's menu.

## If Apps Script reports “Action not allowed”

Open the tracker using the same Google account shown in the Apps Script editor. If the tracker asks you to request access, open the Apps Script project with the account that already has access or have the document owner share it privately with the account running the script.

If your tracker is a different Google Doc or a copy, set `TRACKER_DOC_URL` in **Project Settings → Script Properties** to that document's URL. It must contain the **Application Tracker** table. Run `checkTrackerAccess` to confirm that the script can read the table before running `installDailyReminder` again.

If the account can edit the tracker but the standalone project still reports this error, open the tracker in Google Docs and select **Extensions → Apps Script**. Paste the bot code into that document-bound project. Set `TELEGRAM_BOT_TOKEN` there and leave `TRACKER_DOC_URL` unset so the script uses the document it is attached to. Run `checkTrackerAccess`, then `installDailyReminder`. If an earlier project already has Telegram subscription or reminder triggers, remove those triggers there before enabling the new project.

## Reminder schedule

The default daily run is around 9 a.m. Tehran time. Apps Script schedules it within approximately 15 minutes of the configured time. To change the hour, set `REMINDER_HOUR` to a number from 0 through 23 and run `installDailyReminder` again. To stop the daily reminders, remove the `sendInternshipReminders` trigger. To stop processing subscription commands, remove the `syncTelegramSubscriptions` trigger.

The bot sends a reminder on the first run between seven and two days before a deadline, another one day before, and another on the listed deadline date. It skips submitted applications, closed calls, and rolling deadlines. It records successful deliveries for each destination so running it again does not ordinarily repeat a reminder. The tracker provides the exact deadline cutoff time. Enter dates in the **Deadline** column in the format `Jan 21, 2027`.

To review pending reminders in the **Execution log**, run `previewInternshipReminders`. To send pending reminders immediately, run `sendInternshipReminders`.
