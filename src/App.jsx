import { useEffect, useRef, useState } from 'react'
import { ActionIcon, Alert, Button, Card, Container, Group, Paper, Text, Title, Tooltip } from '@mantine/core'
import AddItemDialog from './AddItemDialog.jsx'
import { EditItemDialog } from './CareForm.jsx'
import DeleteItemDialog from './DeleteItemDialog.jsx'
import DemoLogin from './DemoLogin.jsx'
import Icon from './Icon.jsx'
import WashPlanner, { MoveItemDialog } from './WashPlanner.jsx'
import { CompleteWashDialog, WashHistoryDialog, formatLastWash } from './WashHistoryDialogs.jsx'
import { careSummary } from './care.js'
import { deleteCatalogItem, editCatalogItem, getBasketItems, withCatalogData } from './catalogModel.js'
import { COLOR_GROUPS, DEMO_ITEMS, colorGroupLabel, itemTypeLabel } from './data.js'
import { changeDemoSession, readDemoSession } from './demoSession.js'
import { loadWashPlan, saveWashPlan } from './planStorage.js'
import { CatalogStorageConflict, loadSavedData, writeCurrentData } from './storage.js'
import { collectWashItems, commitBatchCompletion, lastWashByItem, previewBatch } from './washHistory.js'
import { makePlan, moveItem, reconcilePlan } from './washPlan.js'
import classes from './App.module.css'

const STORAGE_MESSAGES = {
  conflict: 'Данные изменились в другой вкладке. Изменения этой вкладки не сохранены. Обновите страницу, чтобы загрузить актуальные данные.',
  unavailable: 'Хранилище браузера недоступно. Изменения сохраняются только в памяти и будут потеряны после обновления или закрытия страницы.',
  corrupted: 'Не удалось прочитать сохранение. Исходная запись не изменяется. Можно продолжить работу, но новые изменения будут потеряны после обновления или закрытия страницы.',
}
const SESSION_STORAGE_MESSAGE = 'Не удалось сохранить состояние демо-входа в браузере. Вход или выход действует на этой странице. После обновления состояние может вернуться к ранее сохранённому.'
const PLAN_STORAGE_MESSAGES = {
  unavailable: 'Не удалось сохранить или прочитать план. Изменения плана доступны до обновления страницы.',
  corrupted: 'Не удалось прочитать сохранённый план. Можно составить новый план для этой вкладки. Исходная запись сохранится.',
  blocked: 'Сохранённый план не загружен из-за ошибки чтения каталога. Новый план доступен в памяти.',
}


function loadWorkspace() {
  const { data, storageState } = loadSavedData()
  const { plan, planStorageState } = loadWashPlan()
  const usePlan = storageState !== 'corrupted'
  return {
    model: { data, plan: usePlan ? reconcilePlan(plan, getBasketItems(data)) : null },
    storageState,
    planStorageState: usePlan ? planStorageState : 'blocked',
    savedPlan: plan,
  }
}

function ItemDetails({ item }) {
  return <Text className={classes.itemDetails}>{itemTypeLabel(item.type)} · {colorGroupLabel(item.colorGroup)}</Text>
}

function CatalogCard({ item, selected, lastWash, onAdd, onEdit, onDelete, headingRef }) {
  const basketLabel = selected ? 'В корзине' : 'В корзину'
  return (
    <Card className={classes.itemCard} data-selected={selected || undefined}>
      <div className={classes.cardHead}>
        <span className={classes.itemIcon}><Icon name="shirt" /></span>
        <div className={classes.itemIdentity}>
          <Title order={3} className={classes.itemTitle} ref={headingRef} tabIndex={-1}>{item.name}</Title>
          <ItemDetails item={item} />
        </div>
        <Tooltip label="Удалить вещь" events={{ hover: true, focus: true, touch: false }} position="bottom">
          <ActionIcon className={classes.deleteTrigger} type="button" variant="subtle"
            aria-label={`Удалить вещь: ${item.name}`} onClick={onDelete}>
            <Icon name="trash" size={18} />
          </ActionIcon>
        </Tooltip>
      </div>
      <div className={classes.careLine}><Icon name="care" size={17} /><span>{careSummary(item)}</span></div>
      <Text className={classes.lastWash}>
        {lastWash ? <>Последняя стирка: <time dateTime={lastWash}>{formatLastWash(lastWash)}</time></> : 'Ещё не стирали'}
      </Text>
      <Group gap={8} className={classes.cardActions}>
        <Button variant="light" disabled={selected} data-in-basket={selected || undefined}
          leftSection={<Icon name={selected ? 'check' : 'plus'} size={16} />}
          onClick={onAdd} aria-label={`${basketLabel}: ${item.name}`}>{basketLabel}</Button>
        <Button onClick={onEdit} aria-label={`Изменить: ${item.name}`}>Изменить</Button>
      </Group>
    </Card>
  )
}

export default function App() {
  const [demoSession, setDemoSession] = useState(readDemoSession)
  const [initial] = useState(loadWorkspace)
  const [model, setModel] = useState(initial.model)
  const { data, plan } = model
  const [storageState, setStorageState] = useState(initial.storageState)
  const [planStorageState, setPlanStorageState] = useState(initial.planStorageState)
  const [filter, setFilter] = useState('all')
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [editItemId, setEditItemId] = useState(null)
  const [moveItemId, setMoveItemId] = useState(null)
  const [deleteItemId, setDeleteItemId] = useState(null)
  const [historyOpened, setHistoryOpened] = useState(false)
  const [collectionResult, setCollectionResult] = useState(null)
  const [confirmation, setConfirmation] = useState(null)
  const [completionStatus, setCompletionStatus] = useState(null)
  const completionReview = useRef(null)
  const completionTrigger = useRef(null)
  const focusAfterCompletion = useRef(null)
  const savedData = useRef(initial.model.data)
  const savedPlan = useRef(initial.savedPlan)
  const planHeading = useRef(null)
  const cardHeadings = useRef(new Map())
  const catalogFallback = useRef(null)
  const deleteTrigger = useRef(null)
  const nextFocus = useRef(null)

  useEffect(() => {
    if (storageState !== 'available' || savedData.current === data) return
    try {
      writeCurrentData(data, savedData.current)
      savedData.current = data
    } catch (error) {
      setStorageState(error instanceof CatalogStorageConflict ? 'conflict' : 'unavailable')
    }
  }, [data, storageState])

  useEffect(() => {
    if (planStorageState !== 'available' || !plan || savedPlan.current === plan || savedData.current !== data) return
    try {
      saveWashPlan(plan)
      savedPlan.current = plan
    } catch {
      setPlanStorageState('unavailable')
    }
  }, [data, plan, planStorageState])

  useEffect(() => {
    if (deleteItemId !== null || nextFocus.current === null) return
    const frame = requestAnimationFrame(() => {
      const target = nextFocus.current
      nextFocus.current = null
      if (target.trigger?.isConnected) {
        target.trigger.focus()
      } else {
        (cardHeadings.current.get(target.itemId) ?? catalogFallback.current)?.focus()
      }
    })
    return () => cancelAnimationFrame(frame)
  }, [deleteItemId])

  const sessionMessage = demoSession.persisted ? null : SESSION_STORAGE_MESSAGE
  if (!demoSession.signedIn) {
    return <DemoLogin onSignIn={() => setDemoSession(changeDemoSession(true))} storageMessage={sessionMessage} />
  }

  const lastWashes = lastWashByItem(data.history)
  const selectedIds = new Set(data.basketItemIds)
  const basketItems = getBasketItems(data)
  const visibleItems = filter === 'all' ? data.items : data.items.filter((item) => item.colorGroup === filter)
  const hasExamples = data.items.some((item) => DEMO_ITEMS.some((demo) => demo.id === item.id))

  function updateData(update) {
    setModel((current) => withCatalogData(current, update(current.data)))
  }

  function addItem(values) {
    const item = { id: crypto.randomUUID(), ...values }
    updateData((current) => ({ ...current, items: [...current.items, item] }))
    if (filter !== 'all' && filter !== item.colorGroup) setFilter('all')
    setIsFormOpen(false)
  }

  function saveItemEdit(id, values) {
    setModel((current) => editCatalogItem(current, id, values))
    setEditItemId(null)
  }

  function addToBasket(id) {
    updateData((current) => current.basketItemIds.includes(id) ? current : {
      ...current, basketItemIds: [...current.basketItemIds, id],
    })
  }

  function removeFromBasket(id) {
    updateData((current) => ({
      ...current, basketItemIds: current.basketItemIds.filter((selectedId) => selectedId !== id),
    }))
  }

  function openDelete(itemId, event) {
    deleteTrigger.current = event.currentTarget
    setDeleteItemId(itemId)
  }

  function cancelDelete() {
    nextFocus.current = { trigger: deleteTrigger.current }
    deleteTrigger.current = null
    setDeleteItemId(null)
  }

  function confirmDelete() {
    const index = visibleItems.findIndex((item) => item.id === deleteItemId)
    nextFocus.current = { itemId: (visibleItems[index + 1] ?? visibleItems[index - 1])?.id }
    deleteTrigger.current = null
    setModel((current) => deleteCatalogItem(current, deleteItemId))
    setDeleteItemId(null)
  }

  function signOut() {
    setIsFormOpen(false)
    setEditItemId(null)
    setHistoryOpened(false)
    setCollectionResult(null)
    setConfirmation(null)
    setCompletionStatus(null)
    completionReview.current = null
    completionTrigger.current = null
    focusAfterCompletion.current = null
    setMoveItemId(null)
    setDeleteItemId(null)
    nextFocus.current = null
    deleteTrigger.current = null
    setFilter('all')
    setDemoSession(changeDemoSession(false))
  }

  function refreshWorkspaceForWrite() {
    if (storageState !== 'available' || savedData.current !== data) return null

    const latest = loadWorkspace()
    if (latest.storageState !== 'available') return null

    const catalogChanged = JSON.stringify(latest.model.data) !== JSON.stringify(savedData.current)
    const planChanged = planStorageState === 'available' && latest.planStorageState === 'available'
      && JSON.stringify(latest.savedPlan) !== JSON.stringify(savedPlan.current)
    if (planStorageState === 'available' && latest.planStorageState !== 'available') {
      setPlanStorageState(latest.planStorageState)
    }
    if (!catalogChanged && !planChanged) return model

    const nextData = catalogChanged ? latest.model.data : data
    const nextPlan = planChanged ? latest.savedPlan : plan
    if (catalogChanged) savedData.current = nextData
    if (planChanged) savedPlan.current = latest.savedPlan
    const next = { data: nextData, plan: reconcilePlan(nextPlan, getBasketItems(nextData)) }
    setModel(next)
    return next
  }

  function openCompletion(batchId, event) {
    const preview = previewBatch(model, batchId)
    if (!preview) return

    completionTrigger.current = event.currentTarget
    setCompletionStatus(null)
    const review = { id: crypto.randomUUID(), preview }
    completionReview.current = review
    setConfirmation(review)
  }

  function closeCompletion(finished = false) {
    const trigger = completionTrigger.current
    completionReview.current = null
    completionTrigger.current = null
    focusAfterCompletion.current = { trigger, finished }
    setConfirmation(null)
  }

  function restoreCompletionFocus() {
    const pending = focusAfterCompletion.current
    if (!pending) return
    focusAfterCompletion.current = null
    requestAnimationFrame(() => {
      const target = !pending.finished && pending.trigger?.isConnected ? pending.trigger : planHeading.current
      target?.focus()
    })
  }

  function confirmCompletion(event) {
    if (!confirmation || event.detail > 1 || completionReview.current !== confirmation || confirmation.unavailable) return

    const current = refreshWorkspaceForWrite()
    if (!current) {
      const failed = { ...confirmation, message: 'Не удалось прочитать сохранённые данные. Партия и история не изменены.' }
      completionReview.current = failed
      setConfirmation(failed)
      return
    }
    const result = commitBatchCompletion(current, confirmation.preview, {
      id: confirmation.id,
      completedAt: new Date().toISOString(),
    }, (nextData) => writeCurrentData(nextData, current.data))

    if (result.kind === 'completed') {
      savedData.current = result.model.data
      setModel(result.model)
      setCompletionStatus(`Стирка завершена. В историю добавлена партия. Вещей: ${result.entry.items.length}.`)
      closeCompletion(true)
      return
    }

    let next
    if (result.kind === 'changed') {
      next = { ...confirmation, preview: result.preview, message: 'Партия изменилась. Проверьте актуальный состав и подтвердите ещё раз.' }
    } else if (result.kind === 'storage-error') {
      next = { ...confirmation, message: 'Не удалось сохранить завершение. Корзина и история не изменены. Попробуйте ещё раз.' }
    } else {
      next = { ...confirmation, unavailable: true, message: 'Эта партия больше недоступна для завершения. Закройте окно и проверьте текущий план.' }
    }
    completionReview.current = next
    setConfirmation(next)
  }

  function collectFromHistory(entryId) {
    const current = refreshWorkspaceForWrite()
    const entry = current?.data.history.find(({ id }) => id === entryId)
    if (!entry) {
      setCollectionResult({ entryId, error: 'Не удалось прочитать сохранённые данные. Корзина не изменена.' })
      return
    }

    const { model: next, ...counts } = collectWashItems(current, entry)
    if (next !== current) {
      try {
        writeCurrentData(next.data, current.data)
      } catch {
        setCollectionResult({ entryId, error: 'Не удалось сохранить повторный сбор. Корзина не изменена.' })
        return
      }
      savedData.current = next.data
      setModel(next)
    }
    setCollectionResult({ entryId, ...counts })
  }

  function generatePlan() {
    setModel((current) => ({ ...current, plan: makePlan(getBasketItems(current.data)) }))
    requestAnimationFrame(() => planHeading.current?.focus())
  }

  function applyMove(id, destination) {
    const result = moveItem(plan, basketItems.find((item) => item.id === id), destination, crypto.randomUUID())
    if (result.error) return result.error
    setModel((current) => ({ ...current, plan: result.plan }))
    setMoveItemId(null)
    return null
  }

  return (
    <Container className={classes.app} size={1264}>
      <header className={classes.pageHeader}>
        <div className={classes.brand}>
          <span className="laundry-mark"><Icon name="laundry" size={26} /></span>
          <div>
            <Title order={1} className={classes.pageTitle}>Корзина стирки</Title>
            <Text c="dimmed">Выберите вещи для ближайшей стирки.</Text>
          </div>
        </div>
        <Group className={classes.headerActions} gap={8}>
          <Button variant="filled" leftSection={<Icon name="plus" size={18} />} onClick={() => setIsFormOpen(true)}>Добавить вещь</Button>
          <Button leftSection={<Icon name="history" size={18} />}
            onClick={() => { setCollectionResult(null); setHistoryOpened(true) }}>История</Button>
          <Button onClick={signOut}>Выйти</Button>
        </Group>
      </header>

      {sessionMessage && <Alert className={classes.notice} data-tone="warning" role="alert">{sessionMessage}</Alert>}
      {storageState !== 'available' && <Alert className={classes.notice} data-tone="warning" role="alert">{STORAGE_MESSAGES[storageState]}</Alert>}
      {planStorageState !== 'available' && <Alert className={classes.notice} data-tone="warning" role="alert">{PLAN_STORAGE_MESSAGES[planStorageState]}</Alert>}

      {completionStatus && <Alert className={classes.notice} role="status">{completionStatus}</Alert>}

      <main className={classes.layout}>
        <Paper component="section" className={classes.panel} aria-labelledby="catalog-title">
          <div className={classes.sectionHeading}>
            <span className={classes.sectionIcon}><Icon name="shirt" /></span>
            <Title order={2} id="catalog-title">Каталог</Title>
          </div>
          <Group className={classes.filters} gap={8} role="group" aria-label="Фильтр по цветовой группе">
            {[{ value: 'all', label: 'Все' }, ...COLOR_GROUPS].map((group) => (
              <Button key={group.value} variant={filter === group.value ? 'filled' : 'default'}
                className={classes.filterButton} aria-pressed={filter === group.value}
                onClick={() => setFilter(group.value)}>{group.label}</Button>
            ))}
          </Group>
          {data.items.length === 0 ? (
            <div className={classes.emptyState}>
              <Text>В каталоге пока нет вещей.</Text>
              <Button ref={catalogFallback} variant="filled" onClick={() => setIsFormOpen(true)}>Добавить вещь</Button>
            </div>
          ) : visibleItems.length === 0 ? (
            <div className={classes.emptyState}>
              <Text>В этой цветовой группе пока нет вещей.</Text>
              <Button ref={catalogFallback} onClick={() => setFilter('all')}>Показать все вещи</Button>
            </div>
          ) : (
            <ul className={classes.itemGrid}>
              {visibleItems.map((item) => (
                <li key={item.id} className={classes.itemCell}>
                  <CatalogCard item={item} selected={selectedIds.has(item.id)} lastWash={lastWashes.get(item.id)}
                    headingRef={(element) => {
                      if (element) cardHeadings.current.set(item.id, element)
                      else cardHeadings.current.delete(item.id)
                    }}
                    onAdd={() => addToBasket(item.id)}
                    onEdit={() => setEditItemId(item.id)}
                    onDelete={(event) => openDelete(item.id, event)} />
                </li>
              ))}
            </ul>
          )}
          {hasExamples && <Text className={classes.demoNote}>Начальные шесть вещей — примеры. Вы можете добавить свои.</Text>}
        </Paper>

        <div className={classes.side}>
          <Paper component="section" className={classes.panel} aria-labelledby="basket-title">
            <Group justify="space-between" gap={8}>
              <div className={classes.sectionHeading}>
                <span className={classes.sectionIcon}><Icon name="basket" /></span>
                <Title order={2} id="basket-title">Корзина</Title>
              </div>
              <Text className={classes.basketCount} role="status" aria-label={`Выбрано вещей: ${basketItems.length}`}>{basketItems.length}</Text>
            </Group>
            {basketItems.length === 0 ? (
              <div className={classes.emptyState}><Text>Корзина пуста. Выберите вещи в каталоге.</Text></div>
            ) : (
              <ul className={classes.basketList}>
                {basketItems.map((item) => (
                  <li className={classes.basketItem} key={item.id}>
                    <div className={classes.basketDetails}>
                      <Title order={3} className={classes.itemTitle}>{item.name}</Title>
                      <ItemDetails item={item} />
                    </div>
                    <Button className={classes.removeButton} leftSection={<Icon name="minus" size={14} />}
                      onClick={() => removeFromBasket(item.id)} aria-label={`Убрать из корзины: ${item.name}`}>Убрать</Button>
                  </li>
                ))}
              </ul>
            )}
            {!plan && <Button fullWidth variant="filled" disabled={!basketItems.length}
              leftSection={<Icon name="plan" size={18} />} onClick={generatePlan}>Составить план стирки</Button>}
          </Paper>

          {plan && <WashPlanner plan={plan} items={basketItems} headingRef={planHeading}
            onReset={generatePlan} onMove={setMoveItemId} onCare={setEditItemId} onComplete={openCompletion} />}
        </div>
      </main>

      <Text component="footer" className={classes.pageFooter}>Каталог, корзина, план и история хранятся в этом браузере.</Text>
      <AddItemDialog opened={isFormOpen} onSave={addItem} onCancel={() => setIsFormOpen(false)} />
      <EditItemDialog item={data.items.find((item) => item.id === editItemId)}
        onSave={saveItemEdit} onClose={() => setEditItemId(null)} />
      <CompleteWashDialog confirmation={confirmation} onConfirm={confirmCompletion}
        onCancel={() => closeCompletion()} onAfterClose={restoreCompletionFocus} />
      <WashHistoryDialog opened={historyOpened} records={data.history} result={collectionResult}
        onCollect={collectFromHistory} onClose={() => setHistoryOpened(false)} />
      <DeleteItemDialog item={data.items.find((item) => item.id === deleteItemId)}
        onCancel={cancelDelete} onConfirm={confirmDelete} />
      <MoveItemDialog item={basketItems.find((item) => item.id === moveItemId)} plan={plan}
        onMove={applyMove} onClose={() => setMoveItemId(null)} />
    </Container>
  )
}
