import { expect, test } from '@playwright/test'
import { mockAccounts, mockSupabase } from './supabase-mock.js'
import { useTestWorkspaces } from './live-fixtures.js'

const live = process.env.E2E_REAL === '1'

function accounts() {
  if (!live) return mockAccounts.map(({ email }) => ({ email, password: 'synthetic input for mock' }))
  const pair = ['A', 'B'].map((label) => ({
    email: process.env['SUPABASE_E2E_EMAIL_' + label],
    password: process.env['SUPABASE_E2E_PASSWORD_' + label],
  }))
  if (!process.env.VITE_SUPABASE_URL || !process.env.VITE_SUPABASE_PUBLISHABLE_KEY
    || pair.some(({ email, password }) => !email || !password) || pair[0].email === pair[1].email) {
    throw new Error('Для живой проверки задайте публичные настройки Supabase и две отдельные пары тестовых логинов.')
  }
  return pair
}

async function signIn(page, account) {
  try {
    await page.getByLabel('Электронная почта', { exact: true }).fill(account.email)
    await page.getByLabel('Пароль', { exact: true }).fill(account.password)
    await page.getByRole('button', { name: 'Войти', exact: true }).click()
  } catch {
    throw new Error('Не удалось заполнить форму входа и отправить её.')
  }
}

async function createItem(page, name, type, temperature) {
  await page.getByRole('banner').getByRole('button', { name: 'Добавить вещь', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Добавить вещь', exact: true })
  await dialog.getByLabel('Название', { exact: true }).fill(name)
  await dialog.getByLabel('Тип', { exact: true }).selectOption({ label: type })
  await dialog.getByLabel('Цветовая группа', { exact: true }).selectOption({ label: 'Светлые' })
  await dialog.getByLabel('Максимальная температура', { exact: true }).selectOption({ label: temperature + ' °C' })
  await dialog.getByLabel('Режим стирки', { exact: true }).selectOption({ label: 'Обычная машинная' })
  await dialog.getByRole('button', { name: 'Сохранить', exact: true }).click()
  await expect(dialog).toBeHidden()
}

async function runScenario(page, context, pair, realClients) {
  const name = '<strong>Тестовая футболка</strong>'
  const shirt = 'Тестовая рубашка'
  const oldLocalName = 'Локальная вещь ИДЗ1, только в браузере'
  await context.addInitScript((name) => {
    const key = 'laundry-basket:v1'
    if (localStorage.getItem(key)) return
    localStorage.setItem(key, JSON.stringify({
      schemaVersion: 1, items: [{ id: 'legacy', name, type: 'shirt', colorGroup: 'light' }],
      basketItemIds: [], history: [],
    }))
  }, oldLocalName)

  let releaseB
  const pauseB = new Promise((resolve) => { releaseB = resolve })
  if (!realClients) {
    await mockSupabase(context, (account) => account.id === mockAccounts[1].id ? pauseB : Promise.resolve())
  }

  await page.goto('./')
  await signIn(page, pair[0])
  const catalog = page.getByRole('region', { name: 'Каталог', exact: true })
  const basket = page.getByRole('region', { name: 'Корзина', exact: true })
  await expect(catalog).toBeVisible()
  await expect(catalog.getByText(oldLocalName, { exact: true })).toHaveCount(0)

  await createItem(page, name, 'Футболка', 30)
  const nameHeading = catalog.getByRole('heading', { name, exact: true })
  await expect(nameHeading).toBeVisible()
  await expect(nameHeading.locator('strong')).toHaveCount(0)
  await createItem(page, shirt, 'Рубашка', 40)
  for (const item of [name, shirt]) {
    await catalog.getByRole('button', { name: 'В корзину: ' + item, exact: true }).click()
    await expect(basket.getByRole('heading', { name: item, exact: true })).toBeVisible()
  }

  await basket.getByRole('button', { name: 'Составить план стирки' }).click()
  const plan = page.getByRole('region', { name: 'План стирки', exact: true })
  const firstBatch = plan.getByRole('region', { name: 'Партия 1', exact: true })
  await expect(firstBatch.getByText('30 °C', { exact: true })).toBeVisible()
  await firstBatch.getByRole('button', { name: 'Стирка завершена: партия 1' }).click()
  await page.getByRole('dialog', { name: 'Завершить стирку?' })
    .getByRole('button', { name: 'Завершить стирку', exact: true }).click()
  await expect(basket.getByText('Корзина пуста.', { exact: false })).toBeVisible()

  const historyButton = page.getByRole('button', { name: 'История', exact: true })
  await historyButton.click()
  const history = page.getByRole('dialog', { name: 'История стирок', exact: true })
  await expect(history.getByRole('article').filter({ hasText: name })).toContainText('30 °C')
  await page.reload()
  await expect(nameHeading).toBeVisible()
  await expect(basket.getByText('Корзина пуста.', { exact: false })).toBeVisible()
  await historyButton.click()
  await expect(history.getByRole('article').filter({ hasText: name })).toContainText('30 °C')
  await history.getByRole('button', { name: 'Закрыть историю' }).click()

  const signOut = page.getByRole('button', { name: 'Выйти', exact: true })
  await signOut.click()
  await signIn(page, pair[1])
  if (!realClients) {
    await expect(page.getByText('Загрузка каталога…')).toBeVisible()
    await expect(page.getByText(name, { exact: true })).toHaveCount(0)
    releaseB()
  }
  await expect(catalog).toBeVisible()
  await expect(nameHeading).toHaveCount(0)
  await historyButton.click()
  await expect(history.getByText('История пока пуста')).toBeVisible()
  await history.getByRole('button', { name: 'Закрыть историю' }).click()

  if (realClients) {
    const [a, b] = realClients
    const read = await b.client.from('laundry_workspaces').select('owner_id').eq('owner_id', a.id)
    expect(Boolean(read.error)).toBe(false)
    expect(read.data).toEqual([])
    const { revision } = await a.store.load()
    const update = await b.client.from('laundry_workspaces').update({ revision })
      .eq('owner_id', a.id).select('owner_id')
    expect(Boolean(update.error)).toBe(false)
    expect(update.data).toEqual([])
  }

  await signOut.click()
  await signIn(page, pair[0])
  await expect(nameHeading).toBeVisible()
  await historyButton.click()
  await expect(history.getByRole('article').filter({ hasText: name })).toContainText('30 °C')
  await history.getByRole('button', { name: 'Закрыть историю' }).click()
  await catalog.getByRole('button', { name: 'Изменить: ' + name, exact: true }).click()
  const edit = page.getByRole('dialog', { name: 'Изменить вещь', exact: true })
  await edit.getByLabel('Режим стирки', { exact: true }).selectOption({ label: 'Ручная стирка' })
  await edit.getByRole('button', { name: 'Сохранить', exact: true }).click()
  await expect(edit).toBeHidden()

  const openReview = async () => {
    await history.getByRole('button', { name: 'Собрать снова', exact: true }).click()
    const review = page.getByRole('dialog', { name: 'Что изменилось с прошлой стирки?', exact: true })
    await expect(review).toBeVisible()
    return review
  }
  await historyButton.click()
  let review = await openReview()
  await expect(review).toContainText('Сейчас указана ручная стирка')
  await expect(review).toContainText('Обычная машинная · 40 °C')
  await expect(review).toContainText('Обычная машинная · 30 °C')
  await review.getByRole('button', { name: 'Отмена', exact: true }).click()
  await history.getByRole('button', { name: 'Закрыть историю' }).click()
  await expect(basket.getByText('Корзина пуста.', { exact: false })).toBeVisible()

  await historyButton.click()
  review = await openReview()
  await review.getByRole('button', { name: 'Добавить в корзину', exact: true }).click()
  await expect(history.getByText('Добавлено: 2.', { exact: false })).toBeVisible()
  await expect(history.getByRole('article').filter({ hasText: name })).toContainText('30 °C')
  await history.getByRole('button', { name: 'Закрыть историю' }).click()

  await expect(basket.getByRole('heading', { name, exact: true })).toBeVisible()
  await expect(firstBatch.getByText('40 °C', { exact: true })).toBeVisible()
  await expect(plan.getByText('Ручная стирка', { exact: true })).toBeVisible()
  await expect(plan.getByText(name, { exact: true })).toBeVisible()
  await page.reload()
  await expect(firstBatch.getByText('40 °C', { exact: true })).toBeVisible()
  const legacy = await page.evaluate(() => JSON.parse(localStorage.getItem('laundry-basket:v1')).items[0].name)
  expect(legacy).toBe(oldLocalName)
}

test('built app: login, completed wash, reload, A → B → A and exact repeat preview', async ({ page, context }) => {
  const pair = accounts()
  if (live) await useTestWorkspaces(pair, (clients) => runScenario(page, context, pair, clients))
  else await runScenario(page, context, pair)
})
