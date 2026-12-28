// Компонент предмета стойки по id из pickupRegistry.js
import DialogPizzaBox from '../ui/DialogPizzaBox.jsx'

const VIEWS = { pizzaBox: DialogPizzaBox }
export const pickupView = id => VIEWS[id] ?? null
