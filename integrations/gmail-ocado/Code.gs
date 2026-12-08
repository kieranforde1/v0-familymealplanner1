/**
 * Sends Ocado order emails from your Gmail to the Family Meal Planner.
 * Runs inside your own Google account; nothing else can read your mail.
 *
 * Setup: see README.md next to this file. In short:
 *   1. Project Settings → Script properties: APP_URL (e.g. https://your-app.vercel.app) and APP_TOKEN
 *      (the same value as OCADO_EXTENSION_TOKEN in Vercel).
 *   2. Run `backfill` once, then `refreshAll`, then `install`.
 */

var SENDER = 'noreply@email.ocado.com';
var QUERY =
  'from:' + SENDER + ' subject:("Confirmation of your order" OR "upcoming Ocado delivery" OR receipt OR cancelled OR cancellation)';
var BATCH = 5;

/** Hourly: emails from the last 3 days (the app ignores ones it has already seen). */
function syncRecent() {
  sync_(QUERY + ' newer_than:3d');
  refresh_(2);
}

/** Once: the last 13 months of order emails. */
function backfill() {
  sync_(QUERY + ' newer_than:400d');
}

/** After a backfill: works out what each product is and builds stock (may take a few minutes). */
function refreshAll() {
  refresh_(8);
}

/** Sets up the hourly run. */
function install() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'syncRecent') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('syncRecent').timeBased().everyHours(1).create();
}

function sync_(query) {
  var messages = [];
  for (var start = 0; ; start += 100) {
    var threads = GmailApp.search(query, start, 100);
    threads.forEach(function (t) {
      t.getMessages().forEach(function (m) {
        if (m.getFrom().indexOf(SENDER) >= 0) messages.push(m);
      });
    });
    if (threads.length < 100) break;
  }
  messages.sort(function (a, b) {
    return a.getDate() - b.getDate();
  });

  var counts = {};
  for (var i = 0; i < messages.length; i += BATCH) {
    var emails = messages.slice(i, i + BATCH).map(function (m) {
      return { messageId: m.getId(), subject: m.getSubject(), sentAt: m.getDate().toISOString(), body: m.getBody() };
    });
    var res = post_('/api/ocado/emails', { emails: emails });
    (res.results || []).forEach(function (r) {
      counts[r.status] = (counts[r.status] || 0) + 1;
      if (r.status === 'failed') console.warn('Not read: ' + r.kind + ' ' + r.messageId + ': ' + r.note);
    });
  }
  console.log('Emails: ' + messages.length + ' ' + JSON.stringify(counts));
}

function refresh_(maxRounds) {
  for (var i = 0; i < maxRounds; i++) {
    var res = post_('/api/ocado/orders/refresh', {});
    console.log('Products worked out: ' + res.profiled + ', still to do: ' + res.remaining);
    if (!res.remaining) break;
  }
}

function post_(path, payload) {
  var props = PropertiesService.getScriptProperties();
  var url = (props.getProperty('APP_URL') || '').replace(/\/$/, '');
  var token = props.getProperty('APP_TOKEN');
  if (!url || !token) throw new Error('Set APP_URL and APP_TOKEN in Project Settings → Script properties');
  var res = UrlFetchApp.fetch(url + path, {
    method: 'post',
    contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + token },
    payload: JSON.stringify(payload),
    muteHttpExceptions: true,
  });
  if (res.getResponseCode() >= 300) {
    throw new Error(path + ' returned ' + res.getResponseCode() + ': ' + res.getContentText().slice(0, 300));
  }
  return JSON.parse(res.getContentText());
}
