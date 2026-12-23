import { rateLimit } from 'express-rate-limit'
import { generateVAPIDKeys, sendNotification } from 'web-push'
import { all, get, run } from './database.mjs'

const providers = new Set([
  'fcm.googleapis.com', 'updates.push.services.mozilla.com',
  'web.push.apple.com'
])

export function pushSubscription(input) {
  try {
    const { endpoint, keys } = input
    const url = new URL(endpoint)
    if (endpoint.length > 2048 || url.protocol !== 'https:' || url.username || url.password || url.port || url.hash) return null
    if (!providers.has(url.hostname) && !url.hostname.endsWith('.push.apple.com') && !url.hostname.endsWith('.notify.windows.com')) return null
    if (!/^[\w-]{87}$/.test(keys.p256dh) || !/^[\w-]{22}$/.test(keys.auth)) return null
    return { endpoint: url.href, keys: { p256dh: keys.p256dh, auth: keys.auth } }
  } catch {
    return null
  }
}

function vapidKeys() {
  const saved = get("SELECT value FROM settings WHERE key='webPushVapid'")
  if (saved) return JSON.parse(saved.value)
  run("INSERT OR IGNORE INTO settings VALUES('webPushVapid',?)", JSON.stringify(generateVAPIDKeys()))
  return JSON.parse(get("SELECT value FROM settings WHERE key='webPushVapid'").value)
}

export function registerPush(app, sessionId, bad) {
  const testLimit = rateLimit({
    windowMs: 60_000, limit: 3, keyGenerator: req => req.user.id,
    message: { error: 'Warte eine Minute vor der nächsten Testnachricht.' }
  })
  app.get('/api/push/key', (req, res) => res.json({ publicKey: vapidKeys().publicKey }))
  app.post('/api/push/status', (req, res) => {
    res.json({ active: !!get('SELECT 1 FROM push_subscriptions WHERE endpoint=? AND session_token=?', String(req.body?.endpoint || ''), sessionId(req)) })
  })
  app.put('/api/push/subscription', (req, res) => {
    const subscription = pushSubscription(req.body)
    if (!subscription) bad(400, 'Dieser Push-Dienst oder das Abonnement wird nicht unterstützt.')
    run(`INSERT INTO push_subscriptions VALUES(?,?,?)
      ON CONFLICT(endpoint) DO UPDATE SET session_token=excluded.session_token, subscription=excluded.subscription`,
    subscription.endpoint, sessionId(req), JSON.stringify(subscription))
    res.json({})
  })
  app.delete('/api/push/subscription', (req, res) => {
    run('DELETE FROM push_subscriptions WHERE endpoint=? AND session_token=?', String(req.body?.endpoint || ''), sessionId(req))
    res.json({})
  })
  app.post('/api/push/test', testLimit, async (req, res) => {
    const row = get('SELECT * FROM push_subscriptions WHERE endpoint=? AND session_token=?', String(req.body?.endpoint || ''), sessionId(req))
    if (!row) bad(404, 'Aktiviere Push zuerst auf diesem Gerät.')
    if (!await deliver(row, { body: 'Push ist auf diesem Gerät eingerichtet.', url: '/' })) bad(502, 'Der Push-Dienst hat die Testnachricht nicht angenommen.')
    res.json({})
  })
}

async function deliver(row, payload) {
  try {
    const keys = vapidKeys()
    await sendNotification(JSON.parse(row.subscription), JSON.stringify(payload), {
      TTL: 3600, timeout: 5000,
      vapidDetails: { subject: process.env.PUSH_CONTACT || 'https://jufolab.waytolearn.de', ...keys }
    })
    return true
  } catch (error) {
    if ([404, 410].includes(error.statusCode)) {
      run('DELETE FROM push_subscriptions WHERE endpoint=? AND session_token=? AND subscription=?', row.endpoint, row.session_token, row.subscription)
    }
    return false
  }
}

export function pushProjectRecord(projectId, actor, record, previousAssignees = []) {
  const messages = record.type === 'message'
  const assignees = record.type === 'task' ? record.data.assignees.filter(id => !previousAssignees.includes(id)) : []
  if (!messages && !assignees.length) return
  const devices = all(`SELECT p.*, s.user_id FROM push_subscriptions p
    JOIN sessions s ON s.token=p.session_token JOIN users u ON u.id=s.user_id
    JOIN members m ON m.user_id=u.id AND m.project_id=?
    WHERE s.expires>? AND u.enabled=1 AND u.id<>?`, projectId, Date.now(), actor)
  const payload = {
    body: messages ? 'Neue Nachricht in einem deiner Projekte.' : 'Dir wurde eine Aufgabe zugewiesen.',
    url: '/#' + projectId + (messages ? '/team' : '/tasks/' + record.id)
  }
  for (const device of devices) {
    if (messages || assignees.includes(device.user_id)) void deliver(device, payload)
  }
}
