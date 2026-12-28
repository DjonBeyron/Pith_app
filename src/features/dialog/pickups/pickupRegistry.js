// Предметы «заказ получен» в конце сцены (scene.pickup). 'none' — сцена кончается без ожидания тапа. Новый предмет = строка здесь и компонент в pickupViews.js. Без React.
export const PICKUPS = [
  { id: 'pizzaBox', label: 'Коробка пиццы' },
  { id: 'none', label: 'Без предмета' },
]
export const pickupById = id => PICKUPS.find(p => p.id === id) ?? null
