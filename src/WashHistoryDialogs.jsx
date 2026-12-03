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

export function WashHistoryDialog({ opened, records, result, onCollect, onClose }) {
  return (
    <Modal opened={opened} onClose={onClose} title="История стирок" size={560}
      centered closeOnClickOutside={false} closeButtonProps={{ 'aria-label': 'Закрыть историю' }}>
      {!records.length ? (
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
                <Button onClick={() => onCollect(entry.id)}>Собрать снова</Button>
                {result?.entryId === entry.id && <CollectionResult result={result} />}
              </Paper>
            </li>
          ))}
        </ol>
      )}
    </Modal>
  )
}
