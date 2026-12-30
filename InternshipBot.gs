const TIME_ZONE = 'Asia/Tehran';
const REMINDER_HOUR = 9;
const HANDLER = 'sendInternshipReminders';
const SUBSCRIPTION_HANDLER = 'syncTelegramSubscriptions';
const DAY = 86400000;
const MONTHS = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');

const BOT_COMMANDS = [
  {command: 'start', description: 'Get started'},
  {command: 'help', description: 'See what the bot can do'},
  {command: 'internship_setup', description: 'Subscribe to internship reminders'},
  {command: 'deadlines', description: 'See the next internship deadlines'},
  {command: 'status', description: 'Check your subscription'},
  {command: 'stop', description: 'Unsubscribe from reminders'}
];

const GROUP_COMMANDS = [
  {command: 'help', description: 'See the group commands'},
  {command: 'deadlines', description: 'See the next internship deadlines'},
  {command: 'status', description: 'Check group reminders'},
  {command: 'internship_setup', description: 'Resume group reminders (admins only)'},
  {command: 'stop', description: 'Pause group reminders (admins only)'}
];

function installBotCommands() {
  telegram_('setMyCommands', {
    scope: {type: 'all_private_chats'},
    commands: BOT_COMMANDS
  });
  telegram_('setMyCommands', {
    scope: {type: 'all_group_chats'},
    commands: GROUP_COMMANDS
  });
}

function installDailyReminder() {
  const properties = PropertiesService.getScriptProperties();
  const bot = telegram_('getMe', {});
  properties.setProperty('TELEGRAM_BOT_USERNAME', bot.username.toLowerCase());
  readTracker_();
  installBotCommands();
  const oldTriggers = ScriptApp.getProjectTriggers()
    .filter(trigger => [HANDLER, SUBSCRIPTION_HANDLER].includes(trigger.getHandlerFunction()));
  ScriptApp.newTrigger(HANDLER).timeBased().atHour(REMINDER_HOUR)
    .nearMinute(0).everyDays(1).inTimezone(TIME_ZONE).create();
  ScriptApp.newTrigger(SUBSCRIPTION_HANDLER).timeBased().everyMinutes(5).create();
  oldTriggers.forEach(trigger => ScriptApp.deleteTrigger(trigger));
}

function previewInternshipReminders() {
  const due = pendingReminders_(new Date(), new Map([['preview', true]]));
  console.log(due.map(reminder => reminder.message).join('\n\n') || 'No new reminders for today.');
}

function sendTestMessage() {
  for (const chat of chatIds_().keys()) {
    telegram_('sendMessage', {chat_id: chat, text: 'The internship reminder bot is connected.'});
  }
}

function findChatIds() {
  const properties = PropertiesService.getScriptProperties();
  if (properties.getProperty('TELEGRAM_WEBHOOK_ENABLED') === 'true') {
    const groups = Object.entries(properties.getProperties())
      .filter(([key]) => key.startsWith('discovered-group:'));
    if (!groups.length) {
      const username = properties.getProperty('TELEGRAM_BOT_USERNAME');
      throw new Error('Send /internship_setup@' + username + ' in your group and run findChatIds again.');
    }
    for (const [key, title] of groups) {
      console.log('Group | ' + title + ' → ' + key.slice('discovered-group:'.length));
    }
    return;
  }
  const bot = telegram_('getMe', {});
  const command = '/internship_setup@' + bot.username.toLowerCase();
  const updates = telegram_('getUpdates', {allowed_updates: ['message'], limit: 100});
  const chats = new Map();
  for (const {message} of updates) {
    const input = message?.text?.trim().toLowerCase();
    if (!input) continue;
    const chat = message.chat;
    if (chat.type === 'private' && (input === '/start' || input === '/internship_setup')) {
      chats.set(chat.id, 'Private chat | ' + (chat.username ? '@' + chat.username : chat.first_name));
    }
    if (['group', 'supergroup'].includes(chat.type) && input === command) {
      chats.set(chat.id, 'Group | ' + chat.title);
    }
  }
  if (!chats.size) throw new Error('Tap Start in your private chat with the bot, or send this command in your group: ' + command);
  chats.forEach((title, id) => console.log(title + ' → ' + id));
}

function findGroupId() {
  findChatIds();
}

function installInstantCommands() {
  const properties = PropertiesService.getScriptProperties();
  const url = properties.getProperty('TELEGRAM_WEB_APP_URL')?.trim();
  if (!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(url || '')) {
    throw new Error('Set TELEGRAM_WEB_APP_URL to the deployed Apps Script web app URL ending in /exec.');
  }
  let secret = properties.getProperty('TELEGRAM_WEBHOOK_SECRET');
  if (!secret) {
    secret = Utilities.getUuid() + Utilities.getUuid();
    properties.setProperty('TELEGRAM_WEBHOOK_SECRET', secret);
  }
  properties.setProperty('TELEGRAM_WEBHOOK_TRACKER_URL', trackerUrl_());
  const bot = telegram_('getMe', {});
  properties.setProperty('TELEGRAM_BOT_USERNAME', bot.username.toLowerCase());
  telegram_('setWebhook', {
    url: url + '?key=' + encodeURIComponent(secret),
    allowed_updates: ['message'],
    max_connections: 1
  });
  properties.setProperty('TELEGRAM_WEBHOOK_ENABLED', 'true');
  console.log('Webhook registered. Send a fresh /help in Telegram to test delivery.');
}

function checkInstantCommands() {
  const info = telegram_('getWebhookInfo', {});
  console.log('Webhook registered: ' + Boolean(info.url) +
    '. Pending updates: ' + info.pending_update_count +
    (info.last_error_message ? '. Last delivery error: ' + info.last_error_message : ''));
}

function useScheduledCommands() {
  telegram_('deleteWebhook', {});
  PropertiesService.getScriptProperties().deleteProperty('TELEGRAM_WEBHOOK_ENABLED');
}

function doPost(event) {
  const ok = HtmlService.createHtmlOutput('OK');
  const properties = PropertiesService.getScriptProperties();
  const secret = properties.getProperty('TELEGRAM_WEBHOOK_SECRET');
  if (!secret || event?.parameter?.key !== secret || !event?.postData?.contents) return ok;
  let update;
  try {
    update = JSON.parse(event.postData.contents);
  } catch {
    return ok;
  }
  if (!Number.isSafeInteger(update?.update_id)) return ok;

  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const cache = CacheService.getScriptCache();
    const key = 'telegram-update:' + update.update_id;
    const offset = Number(properties.getProperty('TELEGRAM_UPDATE_OFFSET') || 0);
    if (update.update_id < offset || cache.get(key)) return ok;
    handleTelegramUpdate_(properties, update, properties.getProperty('TELEGRAM_BOT_USERNAME'),
      properties.getProperty('TELEGRAM_WEBHOOK_TRACKER_URL'));
    cache.put(key, 'processed', 21600);
  } finally {
    lock.releaseLock();
  }
  return ok;
}

function handleTelegramUpdate_(properties, update, username, trackerUrl) {
  const message = update.message;
  const chat = message?.chat;
  const command = message?.text?.trim().toLowerCase();
  if (!username || !chat || !command) return;
  if (chat.type === 'private') {
    updateSubscription_(properties, chat.id, command, username, trackerUrl);
    return;
  }
  if (!['group', 'supergroup'].includes(chat.type)) return;
  const input = command.endsWith('@' + username) ?
    command.slice(0, -(username.length + 1)) : command;
  if (!GROUP_COMMANDS.some(({command: name}) => input === '/' + name)) return;

  if (input === '/internship_setup' && command.endsWith('@' + username)) {
    properties.setProperty('discovered-group:' + chat.id, chat.title || 'Telegram group');
  }
  if (['/stop', '/internship_setup'].includes(input)) {
    if (!configuredChatIds_(properties.getProperty('TELEGRAM_CHAT_ID')).includes(String(chat.id))) {
      if (input === '/internship_setup') {
        sendCommandReply_(chat.id, 'This group has not been configured for reminders. Ask the bot owner to add it.');
      }
      return;
    }
    if (!message.from || message.sender_chat) {
      sendCommandReply_(chat.id, 'Send this command from your administrator account, with anonymous posting turned off.');
      return;
    }
    let admins;
    try {
      admins = telegram_('getChatAdministrators', {chat_id: chat.id});
    } catch (error) {
      console.error(error.message);
      sendCommandReply_(chat.id, 'I could not verify the group administrators. Please try again later.');
      return;
    }
    if (!admins.some(admin => admin.user.id === message.from.id)) {
      sendCommandReply_(chat.id, 'Only a group administrator can change group reminders.');
      return;
    }
  }
  updateSubscription_(properties, chat.id, input, username, trackerUrl, true);
}

function syncTelegramSubscriptions() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;
  try {
    const properties = PropertiesService.getScriptProperties();
    if (properties.getProperty('TELEGRAM_WEBHOOK_ENABLED') === 'true') return;
    const username = properties.getProperty('TELEGRAM_BOT_USERNAME');
    if (!username) throw new Error('Run installDailyReminder before syncing subscriptions.');
    const updates = telegram_('getUpdates', {
      allowed_updates: ['message'],
      limit: 100,
      offset: Number(properties.getProperty('TELEGRAM_UPDATE_OFFSET') || 0)
    });
    for (const update of updates) {
      handleTelegramUpdate_(properties, update, username);
      properties.setProperty('TELEGRAM_UPDATE_OFFSET', String(update.update_id + 1));
    }
  } finally {
    lock.releaseLock();
  }
}

function updateSubscription_(properties, chat, command, username, trackerUrl, group = false) {
  const key = 'subscription:' + chat;
  const input = command.endsWith('@' + username) ?
    command.slice(0, -(username.length + 1)) : command;
  let reply;
  switch (input) {
    case '/start':
      reply = 'Welcome! Send /internship_setup to subscribe to internship reminders or /help to see all commands.';
      break;
    case '/help':
      reply = (group ? GROUP_COMMANDS : BOT_COMMANDS).map(({command, description}) => '/' + command + ' · ' + description).join('\n');
      break;
    case '/status':
      if (group) {
        reply = chatIds_().has(String(chat)) ? 'Reminders are on for this group.' :
          'Reminders are off for this group.';
        break;
      }
      reply = chatIds_().has(String(chat)) ?
        'Internship reminders are on for this chat. Send /stop to unsubscribe.' :
        'Internship reminders are off for this chat. Send /internship_setup to subscribe.';
      break;
    case '/deadlines':
      try {
        reply = upcomingDeadlines_(new Date(), trackerUrl);
      } catch (error) {
        console.error(error.message);
        reply = 'I could not load the tracker right now. Please try again later.';
      }
      break;
    case '/internship_setup':
      properties.setProperty(key, 'active');
      reply = group ? 'Internship reminders are on for this group.' :
        'You are subscribed to internship deadline reminders. Send /stop to unsubscribe.';
      break;
    case '/stop':
      properties.setProperty(key, 'stopped');
      reply = group ? 'Internship reminders are paused for this group. An administrator can use /internship_setup to resume.' :
        'You are unsubscribed from internship deadline reminders.';
      break;
    default:
      return;
  }
  sendCommandReply_(chat, reply);
}

function sendCommandReply_(chat, reply) {
  try {
    telegram_('sendMessage', {chat_id: chat, text: reply});
  } catch (error) {
    console.error(error.message);
  }
}

function sendInternshipReminders() {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const now = new Date();
    const chats = chatIds_();
    const properties = PropertiesService.getScriptProperties();
    let failed = 0;
    for (const reminder of pendingReminders_(now, chats)) {
      try {
        telegram_('sendMessage', {
          chat_id: reminder.chat,
          text: reminder.message,
          link_preview_options: {is_disabled: true}
        });
      } catch (error) {
        console.error(error.message);
        failed++;
        continue;
      }
      properties.setProperty(reminder.key, String(now.getTime()));
    }
    for (const [key, sentAt] of Object.entries(properties.getProperties())) {
      if (key.startsWith('sent:') && Number(sentAt) < now.getTime() - 60 * DAY) {
        properties.deleteProperty(key);
      }
    }
    if (failed) throw new Error(failed + ' reminder(s) could not be sent.');
  } finally {
    lock.releaseLock();
  }
}

function pendingReminders_(now, chats) {
  const today = trackerDay_(now);
  const sent = PropertiesService.getScriptProperties().getProperties();
  const reminders = new Map();
  const rows = readTracker_();
  for (const [chat, includeDetails] of chats) {
    for (const row of rows) {
      const reminder = buildReminder_(row, today, chat, includeDetails);
      if (reminder && !sent[reminder.key]) reminders.set(reminder.key, reminder);
    }
  }
  return [...reminders.values()];
}

function checkTrackerAccess() {
  const rows = readTracker_();
  console.log('Tracker access confirmed. Programs found: ' + rows.length);
}

function trackerUrl_() {
  const value = PropertiesService.getScriptProperties().getProperty('TRACKER_DOC_URL')?.trim();
  if (!value) {
    const boundTracker = DocumentApp.getActiveDocument();
    if (boundTracker) return boundTracker.getUrl();
    throw new Error('Set TRACKER_DOC_URL to the tracker document in Script Properties.');
  }
  if (!/^https:\/\/docs\.google\.com\/document\/d\/[A-Za-z0-9_-]+(?:[/?#]|$)/.test(value)) {
    throw new Error('TRACKER_DOC_URL must be a link to a Google Docs document.');
  }
  return value;
}

function readTracker_(url) {
  const configured = url || PropertiesService.getScriptProperties().getProperty('TRACKER_DOC_URL')?.trim();
  let body;
  try {
    const boundTracker = configured ? null : DocumentApp.getActiveDocument();
    body = (boundTracker || DocumentApp.openByUrl(configured || trackerUrl_())).getBody();
  } catch (error) {
    throw new Error('Apps Script could not read the tracker. Open it with the Google account running this project and verify that account has access. If you use a different tracker document, set TRACKER_DOC_URL in Script Properties. Google reported: ' + error.message);
  }
  for (const table of body.getTables()) {
    if (table.getNumRows() === 0) continue;
    const header = tableCells_(table.getRow(0)).map(value => value.toLowerCase());
    const columns = ['program', 'deadline', 'application status', 'call status']
      .map(label => header.indexOf(label));
    if (columns.includes(-1)) continue;
    return Array.from({length: table.getNumRows() - 1}, (_, index) => {
      const cells = tableCells_(table.getRow(index + 1));
      const [program, deadline, application, call] = columns.map(column => cells[column] || '');
      return {program, deadline, application, call};
    });
  }
  throw new Error('The Application Tracker table or its required columns could not be found.');
}

function tableCells_(row) {
  return Array.from({length: row.getNumCells()}, (_, index) => row.getCell(index).getText().trim());
}

function parseDeadline_(value) {
  const match = /^([a-z]+)\.?\s+(\d{1,2}),\s*(\d{4})$/i.exec(value);
  if (!match) return null;
  const month = MONTHS.indexOf(match[1].slice(0, 3).toLowerCase());
  const day = Number(match[2]);
  const year = Number(match[3]);
  const time = Date.UTC(year, month, day);
  return month >= 0 && new Date(time).getUTCDate() === day ? time : null;
}

function actionableDeadline_(row) {
  if (!row.program || /^(submitted|withdrawn|accepted|rejected)\b/i.test(row.application) ||
      /\bclosed\b/i.test(row.call)) return null;
  if (/^rolling\b/i.test(row.deadline) || !row.deadline) return null;
  const deadline = parseDeadline_(row.deadline);
  if (deadline === null) console.warn('Unrecognized deadline: ' + row.program + ' | ' + row.deadline);
  return deadline;
}

function upcomingDeadlines_(now, trackerUrl) {
  const today = trackerDay_(now);
  const upcoming = readTracker_(trackerUrl)
    .map(row => ({row, deadline: actionableDeadline_(row)}))
    .filter(({deadline}) => deadline !== null && deadline >= today)
    .sort((first, second) => first.deadline - second.deadline)
    .slice(0, 10);
  if (!upcoming.length) return 'There are no upcoming fixed deadlines in the tracker.';
  return ['Upcoming internship deadlines', ...upcoming.map(({row, deadline}) =>
    row.program + ' · ' + row.deadline + ' · ' + daysRemaining_((deadline - today) / DAY))].join('\n');
}

function trackerDay_(now) {
  return Date.parse(Utilities.formatDate(now, TIME_ZONE, 'yyyy-MM-dd') + 'T00:00:00Z');
}

function daysRemaining_(days) {
  if (days === 0) return 'Due today';
  return days === 1 ? '1 day left' : days + ' days left';
}

function buildReminder_(row, today, chat, includeDetails) {
  const deadline = actionableDeadline_(row);
  if (deadline === null) return null;
  const days = (deadline - today) / DAY;
  if (days < 0 || days > 7) return null;
  const stage = days === 0 ? 0 : days === 1 ? 1 : 7;
  const when = daysRemaining_(days);
  const identity = JSON.stringify([chat, row.program.toLowerCase(), deadline, stage]);
  const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, identity);
  const lines = ['Internship reminder', row.program + ' · ' + row.deadline + ' · ' + when];
  if (includeDetails) {
    lines.push('Application status: ' + row.application, 'Call status: ' + row.call,
      'See the tracker for the exact cutoff time and details:', trackerUrl_());
  }
  return {
    chat,
    key: 'sent:' + Utilities.base64EncodeWebSafe(digest),
    message: lines.join('\n')
  };
}

function configuredChatIds_(value) {
  const setting = (value || '').trim();
  const normalized = setting.replace(/[\u0660-\u0669\u06f0-\u06f9]/g, digit =>
    String(digit.charCodeAt(0) & 15));
  const ids = normalized ? normalized.split(/[,\u060c]/).map(id => id.trim()) : [];
  if (ids.some(id => !/^-?[1-9]\d*$/.test(id))) {
    throw new Error('TELEGRAM_CHAT_ID must contain numeric chat IDs separated by commas. Example: 123456789,-1001234567890.');
  }
  return ids;
}

function chatIds_() {
  const properties = PropertiesService.getScriptProperties().getProperties();
  const ids = configuredChatIds_(properties.TELEGRAM_CHAT_ID);
  const chats = new Map(ids.map(id => [id, true]));
  for (const [key, state] of Object.entries(properties)) {
    if (!key.startsWith('subscription:')) continue;
    const id = key.slice('subscription:'.length);
    if (state === 'stopped') chats.delete(id);
    if (state === 'active' && !id.startsWith('-') && !chats.has(id)) chats.set(id, false);
  }
  return chats;
}

function telegram_(method, payload) {
  const token = PropertiesService.getScriptProperties().getProperty('TELEGRAM_BOT_TOKEN')?.trim();
  if (!/^\d+:[A-Za-z0-9_-]+$/.test(token || '')) throw new Error('Set TELEGRAM_BOT_TOKEN in Script Properties using the token from BotFather.');
  let response;
  try {
    response = UrlFetchApp.fetch('https://api.telegram.org/bot' + token + '/' + method, {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify(payload),
      muteHttpExceptions: true,
      followRedirects: false
    });
  } catch {
    throw new Error('Could not connect to Telegram (' + method + ').');
  }
  if (response.getResponseCode() !== 200) {
    throw new Error('Telegram ' + method + ' returned HTTP ' + response.getResponseCode());
  }
  const result = JSON.parse(response.getContentText());
  if (!result.ok) throw new Error('Telegram rejected the request (' + method + ').');
  return result.result;
}
