import { useId } from 'react'
import { Button, Group, Modal, Stack, Text } from '@mantine/core'

export default function DeleteItemDialog({ item, onCancel, onConfirm }) {
  const descriptionId = useId()

  return (
    <Modal opened={Boolean(item)} onClose={onCancel} title="Удалить вещь?"
      centered withCloseButton={false} closeOnClickOutside={false} closeOnEscape
      returnFocus={false} transitionProps={{ duration: 0 }}>
      {item && (
        <Stack gap={16}>
          <Text fw={600} className="wrap-name">{item.name}</Text>
          <Text id={descriptionId} c="dimmed">
            Вещь будет удалена из каталога, корзины и плана стирки.
          </Text>
          <Group justify="flex-end" gap={8}>
            <Button data-autofocus onClick={onCancel}>Отмена</Button>
            <Button variant="filled" data-tone="danger" aria-describedby={descriptionId} onClick={onConfirm}>
              Удалить
            </Button>
          </Group>
        </Stack>
      )}
    </Modal>
  )
}
