import { Alert, Button, Modal, NativeSelect, TextInput, createTheme } from '@mantine/core'
import { palette } from './palette.js'
import classes from './components.module.css'

const fieldClassNames = { input: classes.input, label: classes.label, error: classes.error }

export const theme = createTheme({
  primaryColor: 'terracotta',
  primaryShade: 6,
  colors: {
    terracotta: [palette.soft, palette['soft-hover'], palette['soft-pressed'], '#E9AC92', '#D88463', '#BD5C38', palette.primary, palette['primary-hover'], palette['primary-pressed'], '#552010'],
    gray: ['#FAF9F6', palette.background, palette.subtle, palette.border, '#C7C7BC', '#A5A89B', palette['control-border'], palette.secondary, '#42483F', palette.text],
  },
  fontFamily: '"Segoe UI", Arial, sans-serif',
  fontSizes: { xs: '0.875rem', sm: '0.875rem', md: '1rem', lg: '1.125rem', xl: '1.375rem' },
  lineHeights: { xs: '1.5', sm: '1.5', md: '1.5', lg: '1.4', xl: '1.3' },
  headings: {
    fontFamily: '"Segoe UI", Arial, sans-serif',
    fontWeight: '600',
    sizes: {
      h1: { fontSize: '2.25rem', lineHeight: '1.2' },
      h2: { fontSize: '1.5rem', lineHeight: '1.3' },
      h3: { fontSize: '1.0625rem', lineHeight: '1.4' },
    },
  },
  spacing: { xs: '0.25rem', sm: '0.5rem', md: '1rem', lg: '1.5rem', xl: '2rem' },
  radius: { xs: '0.25rem', sm: '0.5rem', md: '0.75rem', lg: '1rem', xl: '1rem', field: '0.625rem', full: '9999px' },
  defaultRadius: 'md',
  breakpoints: { xs: '36em', sm: '48em', md: '62em', lg: '75em', xl: '88em' },
  respectReducedMotion: true,
  components: {
    Alert: Alert.extend({ classNames: { root: classes.alert, message: classes.alertMessage } }),
    Button: Button.extend({
      defaultProps: { variant: 'default', radius: 'md', size: 'md' },
      classNames: { root: classes.button, label: classes.buttonLabel, inner: classes.buttonInner },
    }),
    TextInput: TextInput.extend({
      defaultProps: { size: 'md', radius: 'field' },
      classNames: fieldClassNames,
    }),
    NativeSelect: NativeSelect.extend({
      defaultProps: { size: 'md', radius: 'field' },
      classNames: fieldClassNames,
    }),
    Modal: Modal.extend({
      defaultProps: { size: 460, padding: 24, radius: 16, xOffset: 16, yOffset: 16 },
      classNames: {
        content: classes.modalContent, header: classes.modalHeader,
        title: classes.modalTitle, body: classes.modalBody, overlay: classes.modalOverlay,
      },
    }),
  },
})

export const cssVariablesResolver = () => ({
  variables: Object.fromEntries(Object.entries(palette).map(([name, value]) => [`--laundry-${name}`, value])),
  light: {
    '--mantine-color-body': palette.background,
    '--mantine-color-text': palette.text,
    '--mantine-color-dimmed': palette.secondary,
    '--mantine-color-error': palette.error,
  },
  dark: {},
})
