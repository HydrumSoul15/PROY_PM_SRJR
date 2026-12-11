import type { SQLiteDatabase } from 'expo-sqlite';
import type { Producto, Usuario, Venta, Respaldo } from '../tipos';
// MODEL · Repositorio · Datos (SQLite)
// Único lugar que escribe SQL. Recibe la base abierta ("db", de expo-sqlite) y entrega/recibe los mismos objetos
// que usa el Modelo (producto, venta con "items", usuario), así el resto de la app no sabe que existe SQL.
// Todo lo que toca varias tablas (una venta, una cancelación, restaurar un respaldo) va en UNA transacción:
// o se guarda completo o no se guarda nada.

const entero = (n: unknown) => Math.max(0, Math.round(Number(n) || 0));
const dinero = (n: unknown) => Math.max(0, Number(n) || 0);

const aProducto = (r: any): Producto => ({
  codigo: r.codigo, nombre: r.nombre, categoria: r.categoria, tipo: r.tipo, presentacion: r.presentacion,
  clave: r.clave || undefined, foto: r.foto || undefined, compra: r.compra, venta: r.venta, stock: r.stock,
});

const aUsuario = (r: any): Usuario => ({ id: r.id, email: r.email, nombre: r.nombre, rol: r.rol, sal: r.sal, hash: r.hash });

const aVenta = (r: any, items: any[]): Venta => ({
  id: r.id, fecha: r.fecha, metodo: r.metodo, total: r.total, ganancia: r.ganancia, usuario: r.usuario ?? undefined,
  ...(r.cancelada ? { cancelada: true, fechaCancelacion: r.fecha_cancelacion ?? undefined } : {}),
  items: items.map((i) => ({
    codigo: i.codigo, nombre: i.nombre, cant: i.cant,
    ...(i.precio !== null ? { precio: i.precio } : {}),
    ...(i.costo !== null ? { costo: i.costo } : {}),
    ...(i.descontado !== null ? { descontado: i.descontado } : {}),
  })),
});

const SQL_PRODUCTO = `
  INSERT INTO productos (codigo, nombre, categoria, tipo, presentacion, clave, foto, compra, venta, stock)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  ON CONFLICT (codigo) DO UPDATE SET
    nombre = excluded.nombre, categoria = excluded.categoria, tipo = excluded.tipo,
    presentacion = excluded.presentacion, clave = excluded.clave, foto = excluded.foto,
    compra = excluded.compra, venta = excluded.venta, stock = excluded.stock`;

const paramsProducto = (p: Producto) => [
  String(p.codigo), p.nombre, p.categoria ?? '', p.tipo ?? '', p.presentacion ?? '', p.clave ?? null, p.foto || null,
  dinero(p.compra), dinero(p.venta), entero(p.stock),
];

const insertarProducto = (txn: SQLiteDatabase, p: Producto) => txn.runAsync(SQL_PRODUCTO, paramsProducto(p));

const insertarUsuario = (txn: SQLiteDatabase, u: Usuario) =>
  txn.runAsync(
    `INSERT INTO usuarios (id, email, nombre, rol, sal, hash) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT (id) DO UPDATE SET email = excluded.email, nombre = excluded.nombre, rol = excluded.rol,
       sal = excluded.sal, hash = excluded.hash`,
    [u.id, u.email, u.nombre, u.rol, u.sal, u.hash]
  );

// verbo = 'INSERT' para una venta nueva (si el id ya existe, falla y se deshace todo);
// 'INSERT OR REPLACE' al restaurar (un respaldo con ventas repetidas no debe tumbar la restauración)
const insertarVenta = async (txn: SQLiteDatabase, v: Venta, verbo = 'INSERT OR REPLACE') => {
  await txn.runAsync(
    `${verbo} INTO ventas (id, fecha, metodo, total, ganancia, usuario, cancelada, fecha_cancelacion)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [v.id, v.fecha, v.metodo, v.total, v.ganancia, v.usuario ?? null, v.cancelada ? 1 : 0, v.fechaCancelacion ?? null]
  );
  for (const i of v.items) {
    await txn.runAsync(
      `INSERT OR REPLACE INTO venta_items (venta_id, codigo, nombre, cant, precio, costo, descontado)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [v.id, String(i.codigo), i.nombre, entero(i.cant), i.precio ?? null, i.costo ?? null, i.descontado ?? null]
    );
  }
};

export const crearRepositorio = (db: SQLiteDatabase) => ({
  // ---------- Lectura ----------
  // Productos y usuarios completos, y solo las ventas desde "desdeISO" (las más viejas se quedan en la base)
  async cargarTodo(desdeISO: string) {
    const products = (await db.getAllAsync<any>('SELECT * FROM productos ORDER BY nombre COLLATE NOCASE')).map(aProducto);
    const users = (await db.getAllAsync<any>('SELECT * FROM usuarios ORDER BY rowid')).map(aUsuario);
    const sales = await this.ventasDesde(desdeISO);
    const fila = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM ventas');
    return { products, users, sales, totalVentas: fila?.n ?? 0 };
  },

  async ventasDesde(desdeISO: string) {
    const filas = await db.getAllAsync<any>('SELECT * FROM ventas WHERE fecha >= ? ORDER BY fecha DESC, id DESC', [desdeISO]);
    if (!filas.length) return [];
    const items = await db.getAllAsync<any>(
      'SELECT * FROM venta_items WHERE venta_id IN (SELECT id FROM ventas WHERE fecha >= ?)',
      [desdeISO]
    );
    const porVenta = new Map<number, any[]>();
    items.forEach((i) => porVenta.set(i.venta_id, [...(porVenta.get(i.venta_id) ?? []), i]));
    return filas.map((f) => aVenta(f, porVenta.get(f.id) ?? []));
  },

  // ---------- Productos ----------
  guardarProducto: (p: Producto) => insertarProducto(db, p),
  async guardarProductos(lista: Producto[]) {
    await db.withExclusiveTransactionAsync(async (txn) => {
      for (const p of lista) await insertarProducto(txn, p);
    });
  },
  eliminarProducto: (codigo: string) => db.runAsync('DELETE FROM productos WHERE codigo = ?', [String(codigo)]),

  // ---------- Ventas ----------
  // Guarda la venta y descuenta las existencias en una sola transacción (nunca bajan de 0)
  async registrarVenta(venta: Venta) {
    await db.withExclusiveTransactionAsync(async (txn) => {
      await insertarVenta(txn, venta, 'INSERT');
      for (const i of venta.items)
        await txn.runAsync('UPDATE productos SET stock = MAX(0, stock - ?) WHERE codigo = ?', [entero(i.cant), String(i.codigo)]);
    });
  },

  // Marca la venta como cancelada y regresa al inventario solo lo que se había descontado
  async cancelarVenta(id: number, fechaISO: string) {
    await db.withExclusiveTransactionAsync(async (txn) => {
      const r = await txn.runAsync('UPDATE ventas SET cancelada = 1, fecha_cancelacion = ? WHERE id = ? AND cancelada = 0', [fechaISO, id]);
      if (!r.changes) return; // ya estaba cancelada o no existe
      const items = await txn.getAllAsync<{ codigo: string; cant: number; descontado: number | null }>('SELECT codigo, cant, descontado FROM venta_items WHERE venta_id = ?', [id]);
      for (const i of items)
        await txn.runAsync('UPDATE productos SET stock = stock + ? WHERE codigo = ?', [entero(i.descontado ?? i.cant), i.codigo]);
    });
  },

  // ---------- Usuarios ----------
  guardarUsuario: (u: Usuario) => insertarUsuario(db, u),
  eliminarUsuario: (id: string) => db.runAsync('DELETE FROM usuarios WHERE id = ?', [id]),

  // ---------- Respaldo ----------
  async exportarTodo() {
    const products = (await db.getAllAsync<any>('SELECT * FROM productos ORDER BY nombre COLLATE NOCASE')).map(aProducto);
    const sales = await this.ventasDesde('0000');
    return { products, sales };
  },

  // Reemplaza productos y ventas por los del respaldo, todo o nada. Los usuarios no se tocan.
  async reemplazarProductosYVentas({ products, sales }: Respaldo) {
    await db.withExclusiveTransactionAsync(async (txn) => {
      await txn.runAsync('DELETE FROM venta_items');
      await txn.runAsync('DELETE FROM ventas');
      await txn.runAsync('DELETE FROM productos');
      for (const p of products) await insertarProducto(txn, p);
      for (const v of sales) await insertarVenta(txn, v);
    });
  },

});
