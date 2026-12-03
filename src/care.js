export const TEMPERATURES = [20, 30, 40, 60, 95]

export const CARE_MODES = [
  { value: 'normal', label: 'Обычная машинная' },
  { value: 'delicate', label: 'Деликатная' },
  { value: 'hand', label: 'Ручная стирка' },
  { value: 'prohibited', label: 'Стирка запрещена' },
]

export function careModeLabel(value) {
  return CARE_MODES.find((mode) => mode.value === value)?.label ?? 'Режим неизвестен'
}

export function readCare(item) {
  return {
    maxTemperature: TEMPERATURES.includes(item.maxTemperature) ? item.maxTemperature : null,
    washMode: CARE_MODES.some((mode) => mode.value === item.washMode) ? item.washMode : null,
  }
}

export function hasCare(item) {
  const { maxTemperature, washMode } = readCare(item)
  return maxTemperature !== null || washMode !== null
}

export function careSummary(item) {
  const { maxTemperature, washMode } = readCare(item)
  if ((washMode === 'hand' || washMode === 'prohibited') && maxTemperature === null) return careModeLabel(washMode)
  if (maxTemperature === null && washMode === null) return 'Уход не указан'
  return [careModeLabel(washMode), maxTemperature === null ? 'Температура неизвестна' : `макс. ${maxTemperature} °C`].join(' · ')
}
