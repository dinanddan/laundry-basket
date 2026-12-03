import { useRef, useState } from 'react'
import { Alert, Button, Group, Modal, NativeSelect, Paper, Stack, Text, Title } from '@mantine/core'
import { careModeLabel, careSummary } from './care.js'
import { colorGroupLabel } from './data.js'
import Icon from './Icon.jsx'
import { SEPARATE_BATCH, describePlan } from './washPlan.js'
import classes from './App.module.css'

const CATEGORY_SECTIONS = [
  { key: 'pending', title: 'Нужно распределить', action: 'move' },
  { key: 'unknown', title: 'Уточните уход', action: 'care' },
  { key: 'hand', title: 'Ручная стирка', note: 'Эти вещи не входят в машинные партии.' },
  { key: 'prohibited', title: 'Стирка запрещена', note: 'На ярлыках этих вещей указан запрет стирки.' },
]

function PlanItem({ item, detail, onMove, onCare }) {
  return (
    <li className={classes.planItem}>
      <div>
        <Text fw={600} className="wrap-name">{item.name}</Text>
        <Text size="sm" c="dimmed">{detail}</Text>
      </div>
      {onMove && <Button onClick={onMove} aria-label={`Изменить партию: ${item.name}`}>Изменить партию</Button>}
      {onCare && <Button onClick={onCare} aria-label={`Уточнить уход: ${item.name}`}>Уточнить уход</Button>}
    </li>
  )
}

function CategorySection({ section, entries, onMove, onCare }) {
  if (!entries.length) return null
  return (
    <section className={classes.planCategory} data-group={section.key} aria-labelledby={`plan-group-${section.key}`}>
      <Title order={3} id={`plan-group-${section.key}`}>{section.title}</Title>
      {section.note && <Text size="sm" c="dimmed">{section.note}</Text>}
      <ul className={classes.plainList}>
        {entries.map(({ item, info, isNew }) => {
          const detail = section.key === 'unknown'
            ? `Не указаны: ${info.missing.join(', ')}.`
            : section.key === 'pending' ? (isNew ? 'Новая вещь в корзине.' : 'Параметры изменились. Выберите партию.') : ''
          return <PlanItem key={item.id} item={item}
            detail={[detail, isNew && section.key !== 'pending' ? 'Новая вещь в корзине.' : ''].filter(Boolean).join(' ') || careSummary(item)}
            onMove={section.action === 'move' ? () => onMove(item.id) : undefined}
            onCare={section.action === 'care' ? () => onCare(item.id) : undefined} />
        })}
      </ul>
    </section>
  )
}

export default function WashPlanner({ plan, items, headingRef, onReset, onMove, onCare, onComplete }) {
  const result = describePlan(plan, items)
  return (
    <Paper component="section" className={classes.panel} aria-labelledby="wash-plan-title">
      <div className={classes.sectionHeading}>
        <span className={classes.sectionIcon}><Icon name="plan" /></span>
        <Title order={2} id="wash-plan-title" ref={headingRef} tabIndex={-1}>План стирки</Title>
      </div>
      <Text size="sm" c="dimmed" className={classes.planIntro}>
        Группировка основана на введённых данных. Сверяйтесь с ярлыком каждой вещи: план не гарантирует совместимость.
      </Text>
      {items.length === 0
        ? <Text c="dimmed">Добавьте вещи в корзину, чтобы составить новый план.</Text>
        : (
          <Stack gap={12}>
            {result.batches.map((batch, index) => (
              <section className={classes.batch} key={batch.id} aria-labelledby={`batch-title-${index}`}>
                <Group justify="space-between" align="flex-start" gap={8}>
                  <div>
                    <Title order={3} id={`batch-title-${index}`}>Партия {index + 1}</Title>
                    <Text size="sm" c="dimmed">{colorGroupLabel(batch.colorGroup)} · {careModeLabel(batch.mode)}</Text>
                  </div>
                  <Text className={classes.temperature} fw={600}>{batch.temperature} °C</Text>
                </Group>
                <Text size="sm" className={classes.batchReason}>
                  Вещей: {batch.items.length}. Совпадают цветовая группа и режим. Температура равна наименьшему максимуму в партии.
                </Text>
                <ul className={classes.plainList}>
                  {batch.items.map((item) => <PlanItem key={item.id} item={item}
                    detail={`Максимум по ярлыку: ${item.maxTemperature} °C`}
                    onMove={() => onMove(item.id)} />)}
                </ul>
                <Button className={classes.batchComplete} leftSection={<Icon name="check" size={16} />}
                  aria-label={`Стирка завершена: партия ${index + 1}`}
                  onClick={(event) => onComplete(batch.id, event)}>Стирка завершена</Button>
              </section>
            ))}
            {CATEGORY_SECTIONS.map((section) => <CategorySection key={section.key} section={section}
              entries={result[section.key]} onMove={onMove} onCare={onCare} />)}
            <Button onClick={onReset}>Заново составить автоматический план</Button>
          </Stack>
        )}
    </Paper>
  )
}

function MoveItemForm({ item, plan, onMove, onClose }) {
  const [target, setTarget] = useState('')
  const [error, setError] = useState(null)
  const targetRef = useRef(null)
  const source = plan.batches.find((batch) => batch.itemIds.includes(item.id))

  async function submit(event) {
    event.preventDefault()
    const message = await onMove(item.id, target)
    if (message) {
      setError(message)
      targetRef.current?.focus()
    }
  }

  return (
    <form onSubmit={submit} noValidate>
      <Stack gap={16}>
        <Text fw={600} className="wrap-name">{item.name}</Text>
        <Text size="sm" c="dimmed">Можно объединять только вещи одной цветовой группы и одного машинного режима.</Text>
        <NativeSelect label="Куда перенести" ref={targetRef} data-autofocus
          value={target} error={error} errorProps={{ role: 'alert' }}
          onChange={(event) => { setTarget(event.target.value); setError(null) }}>
          <option value="">Выберите партию</option>
          <option value={SEPARATE_BATCH} disabled={source?.itemIds.length === 1}>В отдельную партию</option>
          {plan.batches.map((batch, index) => batch.id !== source?.id && (
            <option key={batch.id} value={batch.id}>
              Партия {index + 1} · {colorGroupLabel(batch.colorGroup)} · {careModeLabel(batch.mode)}
            </option>
          ))}
        </NativeSelect>
        {source?.itemIds.length === 1 && plan.batches.length === 1 && (
          <Alert variant="light">Вещь уже в отдельной партии. Других партий пока нет.</Alert>
        )}
        <Group justify="flex-end" gap={8}>
          <Button type="button" onClick={onClose}>Отмена</Button>
          <Button type="submit" variant="filled" disabled={!target}>Подтвердить перенос</Button>
        </Group>
      </Stack>
    </form>
  )
}

export function MoveItemDialog({ item, plan, onMove, onClose }) {
  return (
    <Modal opened={Boolean(item && plan)} onClose={onClose} title="Изменить партию"
      centered closeOnClickOutside={false} closeButtonProps={{ 'aria-label': 'Закрыть' }}>
      {item && plan && <MoveItemForm key={item.id} item={item} plan={plan} onMove={onMove} onClose={onClose} />}
    </Modal>
  )
}
