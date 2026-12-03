import { useEffect, useRef } from 'react'
import { Alert, Button, Group, Modal, Paper, Stack, Text } from '@mantine/core'
import { careModeLabel } from './care.js'
import { colorGroupLabel } from './data.js'
import { newestWashes } from './washHistory.js'
import classes from './WashHistoryDialogs.module.css'

const shortDate = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', year: 'numeric' })
const fullDate = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium', timeStyle: 'short' })

export function formatLastWash(value) {
  return shortDate.format(new Date(value))
}

function BatchParameters({ colorGroup, mode, temperature, count }) {
  return (
    <Text className={classes.parameters} size="sm">
      {colorGroupLabel(colorGroup)} · {careModeLabel(mode)} · {temperature} °C · Вещей: {count}
    </Text>
  )
}

function ItemNames({ items }) {
  return (
    <ul className={classes.itemNames}>
      {items.map(({ id, name }) => <li key={id}>{name}</li>)}
    </ul>
  )
}

export function CompleteWashDialog({ busy, confirmation, onCancel, onConfirm, onAfterClose }) {
  const cancelRef = useRef(null)
  const signature = confirmation?.preview.signature
  useEffect(() => {
    if (!signature) return
    const frame = requestAnimationFrame(() => cancelRef.current?.focus())
    return () => cancelAnimationFrame(frame)
  }, [signature])

  return (
    <Modal opened={Boolean(confirmation)} onClose={onCancel} title="Завершить стирку?"
      centered closeOnClickOutside={false} withCloseButton={false} returnFocus={false}
      onExitTransitionEnd={onAfterClose} transitionProps={{ transition: 'fade', duration: 120 }}>
      {confirmation && (
        <Stack gap={16}>
          <Paper className={classes.entry} withBorder>
            <Text fw={600}>Партия {confirmation.preview.number}</Text>
            <BatchParameters {...confirmation.preview} count={confirmation.preview.items.length} />
            <ItemNames items={confirmation.preview.items} />
          </Paper>
          <Text c="dimmed">Вещи этой партии исчезнут из корзины, останутся в каталоге, а запись появится в истории.</Text>
          {confirmation.message && <Alert data-tone="warning" role="alert">{confirmation.message}</Alert>}
          <Group justify="flex-end" gap={8}>
            <Button ref={cancelRef} data-autofocus onClick={onCancel}>Отмена</Button>
            <Button variant="filled" onClick={onConfirm} disabled={busy || confirmation.unavailable}>Завершить стирку</Button>
          </Group>
        </Stack>
      )}
    </Modal>
  )
}

function CollectionResult({ result }) {
  if (result.error) return <Alert data-tone="warning" role="alert">{result.error}</Alert>
  return (
    <Text className={classes.result} size="sm" role="status">
      Добавлено: {result.added}. Уже в корзине: {result.alreadySelected}. Больше нет в каталоге: {result.missing}.
      {result.added === 0 && (result.alreadySelected > 0 ? ' Все доступные вещи уже в корзине.' : ' В каталоге нет вещей этой партии.')}
    </Text>
  )
}

const COLLECTION_STATUS = {
  add: 'Добавится в корзину',
  selected: 'Уже в корзине',
  missing: 'Удалена из каталога',
}

function describeCurrentCare(care, previous, assigned) {
  if (!care) return null
  if (care.kind === 'hand') return 'Раньше вещь входила в машинную партию. Сейчас указана ручная стирка.'
  if (care.kind === 'prohibited') return 'Раньше вещь входила в машинную партию. Сейчас стирка запрещена.'
  if (care.kind === 'unknown') return 'Уточните уход: ' + care.missing.join(', ') + '.'
  const mode = careModeLabel(care.mode)
  const limit = mode + ' · максимум по ярлыку ' + care.maxTemperature + ' °C.'
  const change = care.mode !== previous.mode ? ' Режим изменился.' : ''
  return limit + change + (assigned ? '' : ' Партия пока не назначена.')
}

function CompareParameters({ batch, previous }) {
  const parts = []
  if (batch.colorGroup !== previous.colorGroup) parts.push(colorGroupLabel(previous.colorGroup) + ' → ' + colorGroupLabel(batch.colorGroup))
  if (batch.mode !== previous.mode) parts.push(careModeLabel(previous.mode) + ' → ' + careModeLabel(batch.mode))
  if (batch.temperature !== previous.temperature) parts.push(previous.temperature + ' → ' + batch.temperature + ' °C')
  return parts.length ? 'Изменилось: ' + parts.join(' · ') + '.' : 'Режим, температура и цветовая группа совпадают.'
}

function CollectionReview({ review, onCancel, onConfirm, busy }) {
  const cancel = useRef(null)
  useEffect(() => {
    cancel.current?.focus()
  }, [review.signature])

  return (
    <Stack gap={16}>
      <Paper className={classes.entry} withBorder>
        <Text fw={600}>Прошлая стирка</Text>
        <Text component="time" dateTime={review.entry.completedAt}>{fullDate.format(new Date(review.entry.completedAt))}</Text>
        <BatchParameters {...review.entry} count={review.entry.items.length} />
        <ItemNames items={review.entry.items} />
      </Paper>
      <Paper className={classes.entry} withBorder>
        <Text component="h3" fw={600}>Вещи сейчас</Text>
        <ul className={classes.itemNames}>
          {review.items.map((item) => (
            <li key={item.id}>
              <Text fw={600}>{item.name}</Text>
              <Text size="sm">{COLLECTION_STATUS[item.status]}</Text>
              {item.care && <Text size="sm" c="dimmed">
                {describeCurrentCare(item.care, review.entry, review.batches.some((batch) => batch.items.some(({ id }) => id === item.id)))}
              </Text>}
            </li>
          ))}
        </ul>
      </Paper>
      <Text component="h3" fw={600}>Машинные партии после подтверждения</Text>
      {review.batches.length ? review.batches.map((batch) => (
        <Paper className={classes.entry} key={batch.id} withBorder>
          <Text fw={600}>{batch.fresh ? 'Новая машинная партия' : 'Существующая партия'}</Text>
          <BatchParameters {...batch} count={batch.items.length} />
          <ItemNames items={batch.items} />
          <Text size="sm"><CompareParameters batch={batch} previous={review.entry} /></Text>
        </Paper>
      )) : <Text c="dimmed">Для этих вещей машинных партий нет.</Text>}
      {review.message && <Alert data-tone="warning" role="alert">{review.message}</Alert>}
      <Group justify="flex-end">
        <Button ref={cancel} onClick={onCancel} disabled={busy}>Отмена</Button>
        <Button variant="filled" disabled={!review.added} loading={busy} onClick={onConfirm}>Добавить в корзину</Button>
      </Group>
    </Stack>
  )
}

export function WashHistoryDialog({ opened, records, result, review, busy, onReview, onConfirm, onCancel, onClose }) {
  return (
    <Modal opened={opened} onClose={review ? onCancel : onClose}
      title={review ? 'Что изменилось с прошлой стирки?' : 'История стирок'} size={560}
      centered closeOnClickOutside={false} closeOnEscape={!busy} withCloseButton={!busy}
      closeButtonProps={{ 'aria-label': review ? 'Закрыть сравнение' : 'Закрыть историю' }}>
      {review ? <CollectionReview review={review} busy={busy} onCancel={onCancel} onConfirm={onConfirm} /> : !records.length ? (
        <Paper className={classes.entry} withBorder>
          <Text fw={600}>История пока пуста</Text>
          <Text c="dimmed" size="sm">Завершите машинную партию в плане стирки, чтобы появилась первая запись.</Text>
        </Paper>
      ) : (
        <ol className={classes.historyList}>
          {newestWashes(records).map((entry) => (
            <li key={entry.id}>
              <Paper component="article" className={classes.entry} withBorder>
                <Text component="time" dateTime={entry.completedAt} fw={600}>{fullDate.format(new Date(entry.completedAt))}</Text>
                <BatchParameters {...entry} count={entry.items.length} />
                <ItemNames items={entry.items} />
                <Button onClick={() => onReview(entry.id)}>Собрать снова</Button>
                {result?.entryId === entry.id && <CollectionResult result={result} />}
              </Paper>
            </li>
          ))}
        </ol>
      )}
    </Modal>
  )
}
