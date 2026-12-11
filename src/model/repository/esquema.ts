import type { SQLiteDatabase } from 'expo-sqlite';
// MODEL · Repositorio · Esquema de la base de datos SQLite
// Cada cambio futuro en las tablas es una versión nueva en MIGRACIONES (nunca se edita una ya publicada):
// al abrir la app se aplican, en orden, solo las que le faltan a ese teléfono (PRAGMA user_version).

const V1 = `
CREATE TABLE meta (
  clave TEXT PRIMARY KEY,
  valor TEXT NOT NULL
);
CREATE TABLE productos (
  codigo       TEXT PRIMARY KEY,
  nombre       TEXT NOT NULL,
  categoria    TEXT NOT NULL DEFAULT '',
  tipo         TEXT NOT NULL DEFAULT '',
  presentacion TEXT NOT NULL DEFAULT '',
  clave        TEXT,
  foto         TEXT,
  compra       REAL NOT NULL DEFAULT 0 CHECK (compra >= 0),
  venta        REAL NOT NULL CHECK (venta >= 0),
  stock        INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0)
);
CREATE INDEX idx_productos_nombre ON productos (nombre COLLATE NOCASE);
CREATE TABLE usuarios (
  id     TEXT PRIMARY KEY,
  email  TEXT NOT NULL UNIQUE,
  nombre TEXT NOT NULL,
  rol    TEXT NOT NULL CHECK (rol IN ('dueño', 'empleado')),
  sal    TEXT NOT NULL,
  hash   TEXT NOT NULL
);
CREATE TABLE ventas (
  id                INTEGER PRIMARY KEY,
  fecha             TEXT NOT NULL,
  metodo            TEXT NOT NULL CHECK (metodo IN ('efectivo', 'tarjeta')),
  total             REAL NOT NULL,
  ganancia          REAL NOT NULL,
  usuario           TEXT,
  cancelada         INTEGER NOT NULL DEFAULT 0,
  fecha_cancelacion TEXT
);
CREATE INDEX idx_ventas_fecha ON ventas (fecha);
CREATE TABLE venta_items (
  venta_id   INTEGER NOT NULL REFERENCES ventas (id) ON DELETE CASCADE,
  codigo     TEXT NOT NULL,
  nombre     TEXT NOT NULL,
  cant       INTEGER NOT NULL CHECK (cant > 0),
  precio     REAL,
  costo      REAL,
  descontado INTEGER,
  PRIMARY KEY (venta_id, codigo)
);
CREATE INDEX idx_items_codigo ON venta_items (codigo);
`;

// V2 retira únicamente la tabla de control de la compatibilidad anterior.
const V2 = `DROP TABLE IF EXISTS meta;`;

export const MIGRACIONES = [V1, V2]; // MIGRACIONES[0] lleva la base de la versión 0 a la 1, y así sucesivamente

// "db" es una SQLiteDatabase de expo-sqlite (o algo con la misma forma, como en las pruebas)
export const prepararBase = async (db: SQLiteDatabase) => {
  await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  const fila = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const actual = fila?.user_version ?? 0;
  for (let v = actual; v < MIGRACIONES.length; v++) {
    await db.withExclusiveTransactionAsync(async (txn) => {
      await txn.execAsync(MIGRACIONES[v]);
      await txn.execAsync(`PRAGMA user_version = ${v + 1}`);
    });
  }
};
