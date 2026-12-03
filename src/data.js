export const ITEM_NAME_ERROR = 'Введите название вещи: одних пробелов недостаточно.'

export const ITEM_TYPES = [
  { value: 't-shirt', label: 'Футболка' },
  { value: 'shirt', label: 'Рубашка' },
  { value: 'trousers', label: 'Брюки' },
  { value: 'jeans', label: 'Джинсы' },
  { value: 'sweater', label: 'Свитер' },
  { value: 'other', label: 'Другое' },
]

export const COLOR_GROUPS = [
  { value: 'light', label: 'Светлые' },
  { value: 'dark', label: 'Тёмные' },
  { value: 'colored', label: 'Цветные' },
]

export const DEMO_ITEMS = [
  { id: 'demo-1', name: 'Белая футболка', type: 't-shirt', colorGroup: 'light' },
  { id: 'demo-2', name: 'Светлая рубашка', type: 'shirt', colorGroup: 'light' },
  { id: 'demo-3', name: 'Чёрные брюки', type: 'trousers', colorGroup: 'dark' },
  { id: 'demo-4', name: 'Тёмные джинсы', type: 'jeans', colorGroup: 'dark' },
  { id: 'demo-5', name: 'Зелёный свитер', type: 'sweater', colorGroup: 'colored' },
  { id: 'demo-6', name: 'Красная футболка', type: 't-shirt', colorGroup: 'colored' },
]

export function itemTypeLabel(value) {
  return ITEM_TYPES.find((type) => type.value === value)?.label ?? value
}

export function colorGroupLabel(value) {
  return COLOR_GROUPS.find((group) => group.value === value)?.label ?? value
}
