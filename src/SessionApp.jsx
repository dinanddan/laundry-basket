import { useEffect, useMemo, useState } from 'react'
import { createClient } from '@supabase/supabase-js'
import { Alert, Button, Container, Group, Paper, Stack, Text, Title } from '@mantine/core'
import App from './App.jsx'
import DemoLogin from './DemoLogin.jsx'
import { changeDemoSession, readDemoSession } from './demoSession.js'
import { createCloudStore, createLocalStore } from './workspaceStore.js'
import { useWorkspace } from './useWorkspace.js'
import classes from './App.module.css'

const endpoint = import.meta.env.VITE_SUPABASE_URL?.trim()
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
const localMode = !endpoint && !publishableKey && (import.meta.env.DEV || import.meta.env.MODE === 'local-demo')
const client = createCloudClient()

function createCloudClient() {
  if (!endpoint || !/^sb_publishable_[A-Za-z0-9_-]+$/.test(publishableKey ?? '')) return null
  try {
    const url = new URL(endpoint)
    if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash) return null
    return createClient(url.origin, publishableKey, {
      auth: { storageKey: 'laundry-basket:auth:v2', detectSessionInUrl: false },
    })
  } catch {
    return null
  }
}

function StatusScreen({ error, text, retry, onSignOut }) {
  return (
    <Container component="main" size={520} py="xl">
      <Paper className={classes.panel}>
        <Stack gap="md">
          <Title order={1}>Корзина стирки</Title>
          {error ? <Alert data-tone="warning" role="alert">{error}</Alert> : <Text role="status">{text}</Text>}
          <Group>
            {retry && <Button onClick={retry}>Повторить</Button>}
            {onSignOut && <Button onClick={onSignOut}>Выйти</Button>}
          </Group>
        </Stack>
      </Paper>
    </Container>
  )
}

function ActiveWorkspace({ ownerId, onSignOut, sessionNotice }) {
  const cloud = Boolean(ownerId)
  const store = useMemo(() => ownerId ? createCloudStore(client, ownerId) : createLocalStore(), [ownerId])
  const workspace = useWorkspace(store)
  if (!workspace.model) {
    return <StatusScreen error={workspace.error} text="Загрузка каталога…"
      retry={workspace.error ? workspace.reloadData : null} onSignOut={onSignOut} />
  }

  return <App workspace={workspace} onSignOut={onSignOut} sessionNotice={sessionNotice} cloud={cloud} />
}

function LocalSession() {
  const [session, setSession] = useState(readDemoSession)
  const sessionNotice = session.persisted ? null : 'Не удалось сохранить состояние демо-входа в браузере.'
  return session.signedIn
    ? <ActiveWorkspace onSignOut={() => setSession(changeDemoSession(false))} sessionNotice={sessionNotice} />
    : <DemoLogin onSignIn={() => setSession(changeDemoSession(true))} storageMessage={sessionNotice} />
}

function CloudSession() {
  const [auth, setAuth] = useState({ ready: false, ownerId: null })
  const [signingOut, setSigningOut] = useState(null)
  useEffect(() => {
    const { data: { subscription } } = client.auth.onAuthStateChange((_event, session) => {
      setAuth({ ready: true, ownerId: session?.user?.id ?? null })
    })
    return () => subscription.unsubscribe()
  }, [])

  async function signIn(email, password) {
    const { error } = await client.auth.signInWithPassword({ email, password })
    if (error) throw new Error('Не удалось войти. Проверьте почту и пароль или попробуйте ещё раз.')
  }

  async function signOut() {
    setSigningOut('pending')
    try {
      const { error } = await client.auth.signOut({ scope: 'local' })
      if (error) throw error
      setAuth({ ready: true, ownerId: null })
      setSigningOut(null)
    } catch {
      setSigningOut('error')
    }
  }

  if (!auth.ready || signingOut === 'pending') {
    return <StatusScreen text={auth.ready ? 'Выход из аккаунта…' : 'Проверка входа…'} />
  }
  if (signingOut === 'error') {
    return <StatusScreen error="Не удалось завершить выход. Попробуйте ещё раз." retry={signOut} />
  }
  if (!auth.ownerId) return <DemoLogin cloud onSignIn={signIn} />

  return <ActiveWorkspace key={auth.ownerId} ownerId={auth.ownerId} onSignOut={signOut} />
}

export default function SessionApp() {
  if (client) return <CloudSession />
  if (localMode) return <LocalSession />
  return <StatusScreen error="Для этого запуска нужны публичные настройки Supabase. См. инструкцию в README." />
}
