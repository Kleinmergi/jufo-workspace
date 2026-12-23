import React, { useEffect, useState } from 'react'
import { api, useAsync } from './shared'

export function PushSettings() {
  const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
  const [active, setActive] = useState(false)
  const [sent, setSent] = useState(false)
  const [ready, setReady] = useState(false)
  const action = useAsync()

  useEffect(() => {
    if (!supported) return
    action.run(async () => {
      const registration = await navigator.serviceWorker.getRegistration()
      const current = await registration?.pushManager.getSubscription()
      if (current) {
        const status = await api('/push/status', { method: 'POST', body: { endpoint: current.endpoint } })
        setActive(status.active)
      }
      setReady(true)
    })
  }, [])

  async function toggle() {
    setSent(false)
    if (!active && await Notification.requestPermission() !== 'granted') {
      throw new Error('Bitte erlaube Benachrichtigungen in den Website-Einstellungen.')
    }
    const registration = await navigator.serviceWorker.getRegistration()
    if (!registration?.active) throw new Error('Lade die Seite neu, damit Push eingerichtet werden kann.')
    const current = await registration.pushManager.getSubscription()
    if (active) {
      if (current) {
        await api('/push/subscription', { method: 'DELETE', body: { endpoint: current.endpoint } })
        await current.unsubscribe()
      }
      setActive(false)
      return
    }
    const { publicKey } = await api('/push/key')
    const key = Uint8Array.from(atob(publicKey.replace(/-/g, '+').replace(/_/g, '/') + '='), c => c.charCodeAt(0))
    let subscription = current
    const currentKey = new Uint8Array(current?.options.applicationServerKey || 0)
    if (current && (currentKey.length !== key.length || !key.every((byte, index) => byte === currentKey[index]))) {
      await current.unsubscribe()
      subscription = null
    }
    subscription ??= await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })
    await api('/push/subscription', { method: 'PUT', body: subscription.toJSON() })
    setActive(true)
  }

  return <section>
    <strong>Push-Benachrichtigungen</strong>
    <p>{supported ? 'Für neue Teamnachrichten und dir zugewiesene Aufgaben.' : 'Push ist hier nicht verfügbar. Auf iPhone und iPad öffne JuFo über den Home-Bildschirm.'}</p>
    {supported && <div className="actions">
      <button className="btn" type="button" disabled={!ready || action.busy} onClick={() => action.run(toggle)}>
        {active ? 'Push auf diesem Gerät deaktivieren' : 'Push auf diesem Gerät aktivieren'}
      </button>
      {active && <button className="btn" type="button" disabled={action.busy} onClick={() => action.run(async () => {
        setSent(false)
        const registration = await navigator.serviceWorker.getRegistration()
        const current = await registration?.pushManager.getSubscription()
        if (!current) { setActive(false); throw new Error('Aktiviere Push erneut.') }
        await api('/push/test', { method: 'POST', body: { endpoint: current.endpoint } })
        setSent(true)
      })}>Testnachricht senden</button>}
    </div>}
    {sent && <p role="status">Testnachricht an den Push-Dienst übergeben.</p>}
    {action.error && <p className="error" role="alert">{action.error}</p>}
  </section>
}
