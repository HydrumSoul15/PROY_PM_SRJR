// Adaptador de pruebas: le da a node:sqlite la misma forma que la SQLiteDatabase de expo-sqlite
// (execAsync, runAsync, getAllAsync, getFirstAsync, withExclusiveTransactionAsync), para probar el SQL real sin teléfono.
const { DatabaseSync } = require('node:sqlite');

const params = (p) => (p.length === 1 && Array.isArray(p[0]) ? p[0] : p);

export const crearBaseDePrueba = () => {
  const raw = new DatabaseSync(':memory:');
  const api = {
    execAsync: async (sql) => raw.exec(sql),
    runAsync: async (sql, ...p) => {
      const r = raw.prepare(sql).run(...params(p));
      return { changes: Number(r.changes), lastInsertRowId: Number(r.lastInsertRowid) };
    },
    getAllAsync: async (sql, ...p) => raw.prepare(sql).all(...params(p)).map((f) => ({ ...f })),
    getFirstAsync: async (sql, ...p) => {
      const f = raw.prepare(sql).get(...params(p));
      return f ? { ...f } : null;
    },
    withExclusiveTransactionAsync: async (task) => {
      raw.exec('BEGIN');
      try {
        await task(api);
        raw.exec('COMMIT');
      } catch (e) {
        raw.exec('ROLLBACK');
        throw e;
      }
    },
    raw,
  };
  return api;
};
