import { useRef, useState } from 'react'
import { Button, Group, Modal, NativeSelect, Stack, Text, TextInput } from '@mantine/core'
import { COLOR_GROUPS, ITEM_NAME_ERROR, ITEM_TYPES } from './data.js'
import { CareFields } from './CareForm.jsx'
import classes from './AddItemDialog.module.css'

function AddItemForm({ onSave, onCancel }) {
  const nameRef = useRef(null)
  const typeRef = useRef(null)
  const colorRef = useRef(null)
  const [name, setName] = useState('')
  const [type, setType] = useState('')
  const [colorGroup, setColorGroup] = useState('')
  const [errors, setErrors] = useState({})
  const [care, setCare] = useState({ maxTemperature: null, washMode: null })

  function handleSubmit(event) {
    event.preventDefault()
    const nextErrors = {}
    if (!name.trim()) nextErrors.name = ITEM_NAME_ERROR
    if (!type) nextErrors.type = 'Выберите тип вещи.'
    if (!colorGroup) nextErrors.colorGroup = 'Выберите цветовую группу.'
    setErrors(nextErrors)

    if (Object.keys(nextErrors).length) {
      if (nextErrors.name) nameRef.current.focus()
      else if (nextErrors.type) typeRef.current.focus()
      else colorRef.current.focus()
      return
    }

    onSave({ name: name.trim(), type, colorGroup, ...care })
  }


  return (
    <form onSubmit={handleSubmit} noValidate>
      <Text className={classes.description}>Введите название, тип и цветовую группу.</Text>
      <Stack gap={16}>
        <TextInput ref={nameRef} data-autofocus id="item-name" name="name" label="Название"
          value={name} onChange={(event) => setName(event.target.value)}
          placeholder="Например, любимая футболка" required withAsterisk={false}
          error={errors.name} errorProps={{ role: 'alert' }} />
        <NativeSelect ref={typeRef} id="item-type" name="type" label="Тип"
          value={type} onChange={(event) => setType(event.target.value)}
          required withAsterisk={false} error={errors.type} errorProps={{ role: 'alert' }}>
          <option value="">Выберите тип</option>
          {ITEM_TYPES.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </NativeSelect>
        <NativeSelect ref={colorRef} id="item-color" name="colorGroup" label="Цветовая группа"
          value={colorGroup} onChange={(event) => setColorGroup(event.target.value)}
          required withAsterisk={false} error={errors.colorGroup} errorProps={{ role: 'alert' }}>
          <option value="">Выберите группу</option>
          {COLOR_GROUPS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </NativeSelect>
        <CareFields values={care} onChange={setCare} />
      </Stack>
      <Group className={classes.actions} justify="flex-end" gap={8}>
        <Button type="button" onClick={onCancel}>Отмена</Button>
        <Button type="submit" variant="filled">Сохранить</Button>
      </Group>
    </form>
  )
}

export default function AddItemDialog({ opened, onSave, onCancel }) {
  return (
    <Modal opened={opened} onClose={onCancel} title="Добавить вещь" centered
      closeOnClickOutside={false} withCloseButton={false} closeOnEscape trapFocus returnFocus
      transitionProps={{ duration: 0 }}>
      {opened && <AddItemForm onSave={onSave} onCancel={onCancel} />}
    </Modal>
  )
}
