// MODEL · Repositorio · Conexión con SQLite (único lugar que abre el archivo micasita.db)
import * as SQLite from 'expo-sqlite';
import { prepararBase } from './esquema';

let abierta: Promise<SQLite.SQLiteDatabase> | null = null;

// Abre la base una sola vez y la deja lista (tablas creadas o actualizadas). Si falla, se puede reintentar.
export const abrirBase = () => {
  if (!abierta) {
    abierta = SQLite.openDatabaseAsync('micasita.db')
      .then(async (db) => {
        await prepararBase(db);
        return db;
      })
      .catch((e) => {
        abierta = null;
        throw e;
      });
  }
  return abierta;
};
