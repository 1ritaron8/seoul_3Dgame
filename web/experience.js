import { createClock } from './simulation-clock.js';

// Demonstration values, not the real shop's menu, prices or opening hours.
export const SHOP = Object.freeze({
  name: '이삭토스트', entrance: [-19.05, .12, -7.55], approach: [-21.5, .12, -7.55], radius: 3.2,
  menu: [
    { id: 'toast', name: '따뜻한 토스트', price: 3500, minutes: 5 },
    { id: 'set', name: '토스트와 음료', price: 5000, minutes: 7 },
  ],
});
export function canEnterShop(position) {
  return position.x < SHOP.entrance[0] && Math.abs(position.y - SHOP.entrance[1]) < .5
    && Math.hypot(position.x - SHOP.entrance[0], position.z - SHOP.entrance[2]) <= SHOP.radius;
}
export function createVisit(clock = createClock()) {
  const state = { mode: 'street', money: 10000, visits: 0, inventory: [], receipt: null };
  return {
    get state() { return { ...state, minutes: clock.minutes, inventory: [...state.inventory] }; },
    enter(position) {
      if (state.mode !== 'street' || !canEnterShop(position)) return false;
      state.mode = 'shop'; state.receipt = null; state.visits++; return true;
    },
    buy(id) {
      const product = SHOP.menu.find(item => item.id === id);
      if (state.mode !== 'shop' || !product || state.receipt || state.money < product.price) return false;
      clock.advanceMinutes(product.minutes);
      state.money -= product.price;
      state.inventory.push(product.name); state.receipt = { ...product }; return true;
    },
    leave() { if (state.mode !== 'shop') return false; state.mode = 'street'; return true; },
  };
}
export function clockText(minutes) {
  return `${String(Math.floor(minutes / 60) % 24).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}
