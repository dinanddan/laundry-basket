import { useRef, useState } from 'react'
import { Alert, Button, Container, Paper, Stack, Text, TextInput, Title } from '@mantine/core'
import Icon from './Icon.jsx'
import appClasses from './App.module.css'
import classes from './DemoLogin.module.css'

export default function DemoLogin({ onSignIn, storageMessage }) {
  const loginRef = useRef(null)
  const passwordRef = useRef(null)
  const [login, setLogin] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState({})

  function handleSubmit(event) {
    event.preventDefault()
    const nextErrors = {}
    const trimmedLogin = login.trim()

    if (!trimmedLogin) {
      nextErrors.login = 'Введите логин.'
    } else if (trimmedLogin !== 'demo') {
      nextErrors.login = 'Для демо-входа используйте логин demo.'
    }
    if (!password.trim()) nextErrors.password = 'Введите непустой вымышленный пароль.'

    setErrors(nextErrors)
    if (nextErrors.login || nextErrors.password) {
      const invalidField = nextErrors.login ? loginRef : passwordRef
      invalidField.current.focus()
      return
    }

    onSignIn()
  }

  return (
    <Container component="main" className={classes.screen}>
      <div className={classes.brand}>
        <span className="laundry-mark"><Icon name="laundry" size={26} /></span>
        <Title order={1} className={appClasses.pageTitle}>Корзина стирки</Title>
      </div>
      <Paper component="section" aria-labelledby="demo-login-title" className={appClasses.panel}>
        <Title order={2} id="demo-login-title" className={appClasses.sectionTitle}>Демо-вход</Title>
        <Text id="demo-login-hint" className={appClasses.muted}>
          Логин <strong>demo</strong>. Подойдёт любой непустой вымышленный пароль.
        </Text>
        {storageMessage && (
          <Alert className={classes.notice} data-tone="warning" role="alert">
            {storageMessage}
          </Alert>
        )}

        <form className={classes.form} onSubmit={handleSubmit} noValidate autoComplete="off"
          aria-labelledby="demo-login-title" aria-describedby="demo-login-hint">
          <Stack gap={16}>
            <TextInput ref={loginRef} id="demo-login" label="Логин"
              value={login} onChange={(event) => setLogin(event.target.value)}
              required withAsterisk={false} autoCapitalize="none" spellCheck={false}
              error={errors.login} errorProps={{ role: 'alert' }} />
            <TextInput ref={passwordRef} id="demo-password" label="Пароль" type="password"
              value={password} onChange={(event) => setPassword(event.target.value)}
              required withAsterisk={false} error={errors.password} errorProps={{ role: 'alert' }} />
            <Button type="submit" variant="filled">Войти</Button>
          </Stack>
        </form>
      </Paper>
    </Container>
  )
}
