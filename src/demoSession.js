const DEMO_SESSION_KEY = 'laundry-basket:demo-auth:v1'

export function readDemoSession() {
  try {
    return {
      signedIn: window.localStorage.getItem(DEMO_SESSION_KEY) === '1',
      persisted: true,
    }
  } catch {
    return { signedIn: false, persisted: false }
  }
}

export function changeDemoSession(signedIn) {
  try {
    if (signedIn) {
      window.localStorage.setItem(DEMO_SESSION_KEY, '1')
    } else {
      window.localStorage.removeItem(DEMO_SESSION_KEY)
    }
    return { signedIn, persisted: true }
  } catch {
    return { signedIn, persisted: false }
  }
}
