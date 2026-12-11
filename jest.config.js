// Pruebas automáticas del Modelo (no necesitan teléfono ni Expo Go). Se corren con: npx jest
module.exports = {
  preset: 'jest-expo',
  testMatch: ['<rootDir>/tests/**/*.test.[jt]s?(x)'],
};
