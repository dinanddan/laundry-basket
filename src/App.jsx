import { useEffect, useRef, useState } from 'react'
import { ActionIcon, Alert, Button, Card, Container, Group, Paper, Text, Title, Tooltip } from '@mantine/core'
import AddItemDialog from './AddItemDialog.jsx'
import { EditItemDialog } from './CareForm.jsx'
import DeleteItemDialog from './DeleteItemDialog.jsx'
import Icon from './Icon.jsx'
import WashPlanner, { MoveItemDialog } from './WashPlanner.jsx'
import { CompleteWashDialog, WashHistoryDialog, formatLastWash } from './WashHistoryDialogs.jsx'
import { careSummary } from './care.js'
import { deleteCatalogItem, editCatalogItem, getBasketItems, withCatalogData } from './catalogModel.js'
import { COLOR_GROUPS, DEMO_ITEMS, colorGroupLabel, itemTypeLabel } from './data.js'
import { confirmWashCollection, lastWashByItem, prepareBatchCompletion, previewBatch, reviewWashCollection } from './washHistory.js'
import { makePlan, moveItem } from './washPlan.js'
import classes from './App.module.css'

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

export default function App({ workspace, onSignOut, sessionNotice, cloud }) {
  const { model, busy, error, notice, reloadData, transact } = workspace
  const { data, plan } = model
  const [filter, setFilter] = useState('all')
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [editItemId, setEditItemId] = useState(null)
  const [moveItemId, setMoveItemId] = useState(null)
  const [deleteItemId, setDeleteItemId] = useState(null)
  const [historyOpened, setHistoryOpened] = useState(false)
  const [collectionResult, setCollectionResult] = useState(null)
  const [collectionReview, setCollectionReview] = useState(null)
  const [confirmation, setConfirmation] = useState(null)
  const [completionStatus, setCompletionStatus] = useState(null)
  const completionReview = useRef(null)
  const completionTrigger = useRef(null)
  const focusAfterCompletion = useRef(null)
  const planHeading = useRef(null)
  const cardHeadings = useRef(new Map())
  const catalogFallback = useRef(null)
  const deleteTrigger = useRef(null)
  const nextFocus = useRef(null)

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

  const lastWashes = lastWashByItem(data.history)
  const selectedIds = new Set(data.basketItemIds)
  const basketItems = getBasketItems(data)
  const visibleItems = filter === 'all' ? data.items : data.items.filter((item) => item.colorGroup === filter)
  const hasExamples = data.items.some((item) => DEMO_ITEMS.some((demo) => demo.id === item.id))

  function updateData(update) {
    return transact((current) => ({ kind: 'saved', model: withCatalogData(current, update(current.data)) }))
  }

  async function addItem(values) {
    const item = { id: crypto.randomUUID(), ...values }
    const result = await updateData((current) => ({ ...current, items: [...current.items, item] }))
    if (result.kind !== 'saved') return
    if (filter !== 'all' && filter !== item.colorGroup) setFilter('all')
    setIsFormOpen(false)
  }

  async function saveItemEdit(id, values) {
    const result = await transact((current) => ({ kind: 'saved', model: editCatalogItem(current, id, values) }))
    if (result.kind === 'saved') setEditItemId(null)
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

  async function confirmDelete() {
    const index = visibleItems.findIndex((item) => item.id === deleteItemId)
    const result = await transact((current) => ({ kind: 'saved', model: deleteCatalogItem(current, deleteItemId) }))
    if (result.kind !== 'saved') return
    nextFocus.current = { itemId: (visibleItems[index + 1] ?? visibleItems[index - 1])?.id }
    deleteTrigger.current = null
    setDeleteItemId(null)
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

  async function confirmCompletion(event) {
    const reviewed = confirmation
    if (!reviewed || event.detail > 1 || completionReview.current !== reviewed || reviewed.unavailable) return

    const result = await transact((current) => prepareBatchCompletion(current, reviewed.preview, {
      id: reviewed.id,
      completedAt: new Date().toISOString(),
    }), true)
    if (completionReview.current !== reviewed || result.kind === 'busy' || result.kind === 'closed') return
    if (result.kind === 'completed') {
      setCompletionStatus(`Стирка завершена. В историю добавлена партия. Вещей: ${result.entry.items.length}.`)
      closeCompletion(true)
      return
    }

    let next
    if (result.kind === 'changed') {
      next = { ...reviewed, preview: result.preview, message: 'Партия изменилась. Проверьте актуальный состав и подтвердите ещё раз.' }
    } else if (result.kind === 'error') {
      next = { ...reviewed, message: 'Не удалось подтвердить сохранение. Закройте окно и загрузите данные перед повтором.' }
    } else {
      next = { ...reviewed, unavailable: true, message: 'Эта партия больше недоступна для завершения. Закройте окно и проверьте текущий план.' }
    }
    completionReview.current = next
    setConfirmation(next)
  }

  function openCollectionReview(entryId) {
    const review = reviewWashCollection(model, entryId)
    if (review) {
      setCollectionResult(null)
      setCollectionReview(review)
    }
  }

  async function confirmCollection() {
    const reviewed = collectionReview
    if (!reviewed) return

    const result = await transact((current) => confirmWashCollection(current, reviewed), true)
    if (result.kind === 'busy' || result.kind === 'closed') return
    if (result.kind === 'changed') {
      setCollectionReview({
        ...result.review, message: 'Данные изменились. Проверьте новое сравнение и подтвердите ещё раз.',
      })
      return
    }
    if (result.kind !== 'ready') {
      setCollectionReview((current) => current && {
        ...current, message: 'Не удалось подтвердить повторный сбор. Закройте сравнение и загрузите данные.',
      })
      return
    }
    const { entryId, added, alreadySelected, missing } = result
    setCollectionResult({ entryId, added, alreadySelected, missing })
    setCollectionReview(null)
  }

  function closeHistory() {
    setCollectionReview(null)
    setHistoryOpened(false)
  }

  async function generatePlan() {
    const result = await transact((current) => ({
      kind: 'saved', model: { ...current, plan: makePlan(getBasketItems(current.data)) },
    }))
    if (result.kind === 'saved') requestAnimationFrame(() => planHeading.current?.focus())
  }

  async function applyMove(id, destination) {
    const result = await transact((current) => {
      const item = getBasketItems(current.data).find((candidate) => candidate.id === id)
      const move = moveItem(current.plan, item, destination, crypto.randomUUID())
      return move.error ? { kind: 'invalid', message: move.error }
        : { kind: 'saved', model: { ...current, plan: move.plan } }
    })
    if (result.kind === 'saved') setMoveItemId(null)
    if (result.kind === 'error') return 'Не удалось сохранить перенос. Загрузите данные перед повтором.'
    return result.message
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
          <Button onClick={onSignOut} disabled={busy}>Выйти</Button>
        </Group>
      </header>

      {(sessionNotice || notice) && <Alert className={classes.notice} data-tone="warning" role="alert">{sessionNotice || notice}</Alert>}
      {busy && <Text size="sm" role="status">Сохранение…</Text>}
      {error && <Alert className={classes.notice} data-tone="warning" role="alert">
        <Group justify="space-between"><Text>{error}</Text><Button onClick={reloadData}>Загрузить данные</Button></Group>
      </Alert>}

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

      <Text component="footer" className={classes.pageFooter}>
        {cloud ? 'Каталог, корзина, план и история хранятся в вашем аккаунте.' : 'Каталог, корзина, план и история хранятся в этом браузере.'}
      </Text>
      <AddItemDialog opened={isFormOpen} onSave={addItem} onCancel={() => setIsFormOpen(false)} />
      <EditItemDialog item={data.items.find((item) => item.id === editItemId)}
        onSave={saveItemEdit} onClose={() => setEditItemId(null)} />
      <CompleteWashDialog busy={busy} confirmation={confirmation} onConfirm={confirmCompletion}
        onCancel={() => closeCompletion()} onAfterClose={restoreCompletionFocus} />
      <WashHistoryDialog opened={historyOpened} records={data.history} result={collectionResult}
        review={collectionReview} busy={busy} onReview={openCollectionReview}
        onConfirm={confirmCollection} onCancel={() => setCollectionReview(null)} onClose={closeHistory} />
      <DeleteItemDialog item={data.items.find((item) => item.id === deleteItemId)}
        onCancel={cancelDelete} onConfirm={confirmDelete} />
      <MoveItemDialog item={basketItems.find((item) => item.id === moveItemId)} plan={plan}
        onMove={applyMove} onClose={() => setMoveItemId(null)} />
    </Container>
  )
}
