/** @jest-environment node */
import { prepararBase, MIGRACIONES } from '../../src/model/repository/esquema';
import { crearRepositorio } from '../../src/model/repository/datos';
import { PRODUCTOS_EJEMPLO as P } from '../fixtures/productos';
import { agregarAlCarrito, crearArticuloLibre } from '../../src/model/carrito';
import { crearVenta, inicioDePeriodo } from '../../src/model/venta';
import { crearBaseDePrueba } from './adaptador';

const DESDE = '0000';
const dueno = { id: 'd1', email: 'dueno@tienda.com', nombre: 'Dueña', rol: 'dueño', sal: 's', hash: 'h' };

const nuevaBase = async () => {
  const db = crearBaseDePrueba();
  await prepararBase(db);
  return { db, repo: crearRepositorio(db) };
};
const stockDe = async (db, codigo) => (await db.getFirstAsync('SELECT stock FROM productos WHERE codigo = ?', [codigo])).stock;
const vender = (repo, carrito, productos, id) => {
  const v = { ...crearVenta({ carrito, productos, metodo: 'efectivo', usuario: 'Ana' }), id };
  return repo.registrarVenta(v).then(() => v);
};

describe('Esquema', () => {
  test('crea las tablas y queda en la última versión; abrir otra vez no repite nada', async () => {
    const { db } = await nuevaBase();
    expect((await db.getFirstAsync('PRAGMA user_version')).user_version).toBe(MIGRACIONES.length);
    await prepararBase(db);
    const tablas = (await db.getAllAsync("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")).map((t) => t.name);
    expect(tablas).toEqual(expect.arrayContaining(['productos', 'usuarios', 'venta_items', 'ventas']));
  });
});

describe('Productos', () => {
  test('guardar es "agrega o actualiza" y cargar los devuelve con la forma del Modelo', async () => {
    const { repo } = await nuevaBase();
    await repo.guardarProductos(P);
    await repo.guardarProducto({ ...P[0], venta: 20, foto: 'file:///a.jpg' });
    const { products } = await repo.cargarTodo(DESDE);
    expect(products).toHaveLength(P.length);
    const coca = products.find((p) => p.codigo === P[0].codigo);
    expect(coca).toMatchObject({ nombre: 'Coca-Cola 600 ml', venta: 20, compra: 12, stock: 24, clave: 'BRBM1', foto: 'file:///a.jpg' });
    expect(products.find((p) => p.codigo === P[1].codigo).foto).toBeUndefined();
  });
  test('eliminar quita solo ese producto', async () => {
    const { repo } = await nuevaBase();
    await repo.guardarProductos(P);
    await repo.eliminarProducto(P[0].codigo);
    expect((await repo.cargarTodo(DESDE)).products).toHaveLength(P.length - 1);
  });
  test('el repositorio nunca guarda precios o existencias negativos (segunda barrera después del formulario)', async () => {
    const { repo } = await nuevaBase();
    await repo.guardarProducto({ ...P[0], venta: -1, stock: -5 }); // el repositorio los deja en 0, no negativos
    const [p] = (await repo.cargarTodo(DESDE)).products;
    expect(p).toMatchObject({ venta: 0, stock: 0 });
  });
});

describe('Ventas', () => {
  test('registrar guarda la venta con sus piezas y descuenta existencias en la misma transacción', async () => {
    const { db, repo } = await nuevaBase();
    await repo.guardarProductos(P);
    const carrito = agregarAlCarrito(agregarAlCarrito([], P[3]), P[3]);
    const v = await vender(repo, carrito, P, 1);
    expect(await stockDe(db, P[3].codigo)).toBe(6);
    const { sales, totalVentas } = await repo.cargarTodo(DESDE);
    expect(totalVentas).toBe(1);
    expect(sales[0]).toEqual({ ...v, usuario: 'Ana' });
  });
  test('vender más de lo que hay deja el stock en 0, y cancelar regresa solo lo que se descontó', async () => {
    const { db, repo } = await nuevaBase();
    await repo.guardarProductos(P);
    const galletas = P[1]; // 3 en existencias
    const carrito = [1, 2, 3, 4, 5].reduce((c) => agregarAlCarrito(c, galletas), []);
    await vender(repo, carrito, P, 2);
    expect(await stockDe(db, galletas.codigo)).toBe(0);
    await repo.cancelarVenta(2, new Date().toISOString());
    expect(await stockDe(db, galletas.codigo)).toBe(3);
    await repo.cancelarVenta(2, new Date().toISOString()); // cancelar dos veces no vuelve a sumar
    expect(await stockDe(db, galletas.codigo)).toBe(3);
    const [v] = (await repo.cargarTodo(DESDE)).sales;
    expect(v.cancelada).toBe(true);
    expect(v.fechaCancelacion).toBeTruthy();
  });
  test('un artículo sin código se registra sin tocar el inventario', async () => {
    const { db, repo } = await nuevaBase();
    await repo.guardarProductos(P);
    const pan = crearArticuloLibre('Pan', 12, 99);
    await vender(repo, agregarAlCarrito([], pan), P, 3);
    const stocks = (await db.getAllAsync('SELECT stock FROM productos ORDER BY codigo')).map((r) => r.stock);
    expect(stocks.reduce((a, b) => a + b, 0)).toBe(P.reduce((a, p) => a + p.stock, 0));
    expect((await repo.cargarTodo(DESDE)).sales[0].items[0]).toMatchObject({ codigo: 'LIBRE-99', descontado: 0 });
  });
  test('si algo falla a la mitad, la transacción se deshace completa (ni venta ni descuento)', async () => {
    const { db, repo } = await nuevaBase();
    await repo.guardarProductos(P);
    await vender(repo, agregarAlCarrito([], P[0]), P, 5);
    const antes = await stockDe(db, P[3].codigo);
    await expect(vender(repo, agregarAlCarrito([], P[3]), P, 5)).rejects.toThrow(); // mismo id: la base lo rechaza
    expect(await stockDe(db, P[3].codigo)).toBe(antes);
    expect((await repo.cargarTodo(DESDE)).totalVentas).toBe(1);
  });
  test('cargar trae solo las ventas del periodo, pero el conteo total incluye las viejas', async () => {
    const { repo } = await nuevaBase();
    await repo.guardarProductos(P);
    const vieja = { ...crearVenta({ carrito: agregarAlCarrito([], P[0]), productos: P, metodo: 'tarjeta', usuario: 'x' }), id: 10, fecha: '2020-01-01T10:00:00.000Z' };
    await repo.registrarVenta(vieja);
    await vender(repo, agregarAlCarrito([], P[0]), P, 11);
    const r = await repo.cargarTodo(inicioDePeriodo(30).toISOString());
    expect(r.sales.map((v) => v.id)).toEqual([11]);
    expect(r.totalVentas).toBe(2);
    expect((await repo.exportarTodo()).sales.map((v) => v.id)).toEqual([11, 10]); // el respaldo sí las lleva todas
  });
});

describe('Usuarios', () => {
  test('guardar, cambiar y eliminar; el correo no se puede repetir', async () => {
    const { repo } = await nuevaBase();
    await repo.guardarUsuario(dueno);
    await repo.guardarUsuario({ ...dueno, hash: 'nuevo' });
    expect((await repo.cargarTodo(DESDE)).users).toEqual([{ ...dueno, hash: 'nuevo' }]);
    await expect(repo.guardarUsuario({ ...dueno, id: 'otro' })).rejects.toThrow();
    await repo.eliminarUsuario('d1');
    expect((await repo.cargarTodo(DESDE)).users).toEqual([]);
  });
});

describe('Respaldo', () => {
  test('restaurar reemplaza productos y ventas, deja intactos los usuarios y es todo o nada', async () => {
    const { db, repo } = await nuevaBase();
    await repo.guardarUsuario(dueno);
    await repo.guardarProductos(P);
    await vender(repo, agregarAlCarrito([], P[0]), P, 1);
    const copia = await repo.exportarTodo();
    await repo.guardarProducto({ ...P[0], nombre: 'Cambiado', stock: 1 });
    await repo.reemplazarProductosYVentas(copia);
    const r = await repo.cargarTodo(DESDE);
    expect(r.products.find((p) => p.codigo === P[0].codigo).nombre).toBe('Coca-Cola 600 ml');
    expect(r.users).toHaveLength(1);
    expect(r.totalVentas).toBe(1);

    const mala = { products: [P[0], { ...P[1], nombre: null }], sales: [] }; // el 2.º producto falla al guardar (nombre obligatorio)
    await expect(repo.reemplazarProductosYVentas(mala)).rejects.toThrow();
    expect((await repo.cargarTodo(DESDE)).products).toHaveLength(P.length); // no se perdió nada
    expect((await db.getFirstAsync('SELECT COUNT(*) AS n FROM ventas')).n).toBe(1);
  });
});

describe('Actualización del esquema SQLite', () => {
  test('la versión 2 conserva productos, ventas y usuarios de la versión 1', async () => {
    const db = crearBaseDePrueba();
    await db.execAsync('PRAGMA foreign_keys = ON;');
    await db.execAsync(MIGRACIONES[0]);
    await db.execAsync('PRAGMA user_version = 1;');
    const repo = crearRepositorio(db);
    await repo.guardarProductos(P);
    await repo.guardarUsuario(dueno);
    await vender(repo, agregarAlCarrito([], P[0]), P, 42);
    const antes = await repo.cargarTodo(DESDE);
    await prepararBase(db);
    await prepararBase(db);
    expect(await repo.cargarTodo(DESDE)).toEqual(antes);
    expect((await db.getFirstAsync('PRAGMA user_version')).user_version).toBe(2);
    expect(await db.getFirstAsync("SELECT name FROM sqlite_master WHERE name = 'meta'")).toBeNull();
  });
});

describe('Rapidez', () => {
  test('con 20,000 productos y 5,000 ventas, cargar todo y guardar una venta tardan menos de 1.5 s', async () => {
    const { db, repo } = await nuevaBase();
    await db.withExclusiveTransactionAsync(async (txn) => {
      for (let i = 0; i < 20000; i++)
        await txn.runAsync('INSERT INTO productos (codigo, nombre, venta, stock) VALUES (?, ?, 10, 20)', [`75${String(i).padStart(11, '0')}`, `Producto ${i}`]);
      for (let i = 0; i < 5000; i++) {
        await txn.runAsync('INSERT INTO ventas (id, fecha, metodo, total, ganancia) VALUES (?, ?, ?, 50, 10)', [i + 100, new Date(Date.now() - i * 60000).toISOString(), 'efectivo']);
        await txn.runAsync('INSERT INTO venta_items (venta_id, codigo, nombre, cant) VALUES (?, ?, ?, 2)', [i + 100, `75${String(i).padStart(11, '0')}`, `Producto ${i}`]);
      }
    });
    let t = Date.now();
    const r = await repo.cargarTodo(inicioDePeriodo(30).toISOString());
    const carga = Date.now() - t;
    expect(r.products).toHaveLength(20000);
    t = Date.now();
    const carrito = agregarAlCarrito([], r.products[0]);
    await vender(repo, carrito, r.products, 999999);
    const venta = Date.now() - t;
    console.log(`Rapidez SQLite: cargar todo ${carga} ms · registrar una venta ${venta} ms`);
    expect(carga).toBeLessThan(1500);
    expect(venta).toBeLessThan(1500);
  });
});
