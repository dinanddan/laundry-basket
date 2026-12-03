import { useRef, useState } from 'react'
import { Alert, Button, Container, Paper, Stack, Text, TextInput, Title } from '@mantine/core'
import Icon from './Icon.jsx'
import appClasses from './App.module.css'
import classes from './DemoLogin.module.css'

export default function DemoLogin({ cloud = false, onSignIn, storageMessage }) {
  const loginRef = useRef(null)
  const passwordRef = useRef(null)
  const [login, setLogin] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState({})

  const [busy, setBusy] = useState(false)
  const [signInError, setSignInError] = useState(null)

  async function handleSubmit(event) {
    event.preventDefault()
    if (busy) return
    setSignInError(null)
    const nextErrors = {}
    const trimmedLogin = login.trim()

    if (cloud && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedLogin)) {
      nextErrors.login = 'Введите адрес электронной почты.'
    } else if (!cloud && !trimmedLogin) {
      nextErrors.login = 'Введите логин.'
    } else if (!cloud && trimmedLogin !== 'demo') {
      nextErrors.login = 'Для демо-входа используйте логин demo.'
    }
    if (cloud ? !password : !password.trim()) nextErrors.password = cloud ? 'Введите пароль.' : 'Введите непустой вымышленный пароль.'

    setErrors(nextErrors)
    if (nextErrors.login || nextErrors.password) {
      const invalidField = nextErrors.login ? loginRef : passwordRef
      invalidField.current.focus()
      return
    }

    setBusy(true)
    try {
      await onSignIn(trimmedLogin, password)
    } catch (error) {
      setSignInError(error.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Container component="main" className={classes.screen}>
      <div className={classes.brand}>
        <span className="laundry-mark"><Icon name="laundry" size={26} /></span>
        <Title order={1} className={appClasses.pageTitle}>Корзина стирки</Title>
      </div>
      <Paper component="section" aria-labelledby="demo-login-title" className={appClasses.panel}>
        <Title order={2} id="demo-login-title" className={appClasses.sectionTitle}>{cloud ? 'Вход в аккаунт' : 'Демо-вход'}</Title>
        <Text id="demo-login-hint" className={appClasses.muted}>
          {cloud ? 'Введите почту и пароль своего учебного аккаунта.' : <>Логин <strong>demo</strong>. Подойдёт любой непустой вымышленный пароль.</>}
        </Text>
        {storageMessage && (
          <Alert className={classes.notice} data-tone="warning" role="alert">
            {storageMessage}
          </Alert>
        )}

        <form className={classes.form} onSubmit={handleSubmit} noValidate autoComplete="off"
          aria-labelledby="demo-login-title" aria-describedby="demo-login-hint">
          <Stack gap={16}>
            {signInError && <Alert data-tone="warning" role="alert">{signInError}</Alert>}
            <TextInput ref={loginRef} id="demo-login" label={cloud ? 'Электронная почта' : 'Логин'}
              type={cloud ? 'email' : 'text'} autoComplete={cloud ? 'username' : 'off'}
              value={login} onChange={(event) => setLogin(event.target.value)}
              required withAsterisk={false} autoCapitalize="none" spellCheck={false}
              error={errors.login} errorProps={{ role: 'alert' }} />
            <TextInput ref={passwordRef} id="demo-password" label="Пароль" type="password" autoComplete={cloud ? 'current-password' : 'off'}
              value={password} onChange={(event) => setPassword(event.target.value)}
              required withAsterisk={false} error={errors.password} errorProps={{ role: 'alert' }} />
            <Button type="submit" variant="filled" loading={busy}>Войти</Button>
          </Stack>
        </form>
      </Paper>
    </Container>
  )
}
