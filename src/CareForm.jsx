import { useId, useRef, useState } from 'react'
import { Button, Group, Modal, NativeSelect, Stack, Text, TextInput } from '@mantine/core'
import { CARE_MODES, TEMPERATURES, readCare } from './care.js'
import { ITEM_NAME_ERROR } from './data.js'

export function CareFields({ values, onChange }) {
  const titleId = useId()

  return (
    <Stack role="group" aria-labelledby={titleId} className="care-fields" gap={12}>
      <div>
        <Text id={titleId} size="sm" fw={600}>Уход по ярлыку</Text>
        <Text size="sm" c="dimmed">Оба параметра необязательны.</Text>
      </div>
      <NativeSelect label="Максимальная температура"
        value={values.maxTemperature ?? ''}
        onChange={(event) => onChange({ ...values, maxTemperature: event.target.value ? Number(event.target.value) : null })}>
        <option value="">Неизвестно</option>
        {TEMPERATURES.map((value) => <option key={value} value={value}>{value} °C</option>)}
      </NativeSelect>
      <NativeSelect label="Режим стирки" value={values.washMode ?? ''}
        onChange={(event) => onChange({ ...values, washMode: event.target.value || null })}>
        <option value="">Неизвестно</option>
        {CARE_MODES.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
      </NativeSelect>
    </Stack>
  )
}

function EditItemForm({ item, onSave, onClose }) {
  const [name, setName] = useState(item.name)
  const [care, setCare] = useState(() => readCare(item))
  const [error, setError] = useState(null)
  const nameRef = useRef(null)

  function submit(event) {
    event.preventDefault()
    if (!name.trim()) {
      setError(ITEM_NAME_ERROR)
      nameRef.current.focus()
      return
    }
    onSave(item.id, { name, ...care })
  }

  return (
    <form onSubmit={submit} noValidate>
      <Stack gap={16}>
        <TextInput label="Название" ref={nameRef} data-autofocus value={name}
          onChange={(event) => { setName(event.target.value); setError(null) }}
          required withAsterisk={false} error={error} errorProps={{ role: 'alert' }} />
        <CareFields values={care} onChange={setCare} />
        <Group justify="flex-end" gap={8}>
          <Button type="button" onClick={onClose}>Отмена</Button>
          <Button type="submit" variant="filled">Сохранить</Button>
        </Group>
      </Stack>
    </form>
  )
}

export function EditItemDialog({ item, onClose, onSave }) {
  return (
    <Modal opened={Boolean(item)} onClose={onClose} title="Изменить вещь"
      centered closeOnClickOutside={false} withCloseButton={false}>
      {item && <EditItemForm key={item.id} item={item} onSave={onSave} onClose={onClose} />}
    </Modal>
  )
}
