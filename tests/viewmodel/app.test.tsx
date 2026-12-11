// Prueba de integración de los ViewModels: usa el AppViewModel y el de Cobro de verdad, con una base SQLite real en
// memoria (en lugar de la del teléfono). Comprueba el recorrido completo: crear dueño → iniciar sesión → registrar
// productos → escanear → cobrar → cancelar → cerrar y volver a abrir la app.
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { crearBaseDePrueba } from '../repository/adaptador';
import { prepararBase } from '../../src/model/repository/esquema';

let mockDb;
jest.mock('../../src/model/repository/basedatos', () => ({ abrirBase: () => Promise.resolve(mockDb) }));
jest.mock('../../src/model/repository/seguridad', () => {
  const crypto = require('crypto');
  return {
    generarSal: () => crypto.randomUUID(),
    hashear: async (pass, sal) => crypto.createHash('sha256').update(sal + pass).digest('hex'),
  };
});

import { AppViewModelProvider, useAppViewModel } from '../../src/viewmodel/AppViewModel';
import { useCartViewModel } from '../../src/viewmodel/useCartViewModel';

global.IS_REACT_ACT_ENVIRONMENT = true;

const coca = { codigo: '7501', nombre: 'Coca-Cola 600 ml', categoria: 'Bebidas', tipo: 'Refresco', presentacion: '600 ml', compra: 12, venta: 18, stock: 10 };
const galletas = { codigo: '7502', nombre: 'Galletas Marías', categoria: 'Abarrotes', tipo: 'Galletas', presentacion: '170 g', compra: 10, venta: 15, stock: 3 };

const arboles = [];
afterEach(async () => {
  while (arboles.length) {
    const a = arboles.pop();
    await act(async () => { try { a.unmount(); } catch (e) { /* ya estaba desmontado */ } });
  }
});

// Monta la app y deja a mano el estado de los dos ViewModels
const montar = async () => {
  const vista = { app: null, cobro: null };
  const Sonda = () => {
    vista.app = useAppViewModel();
    vista.cobro = useCartViewModel();
    return null;
  };
  let arbol;
  await act(async () => {
    arbol = TestRenderer.create(<AppViewModelProvider fallback={null}><Sonda /></AppViewModelProvider>);
  });
  arboles.push(arbol);
  return { vista, arbol };
};
const stock = async (codigo) => (await mockDb.getFirstAsync('SELECT stock FROM productos WHERE codigo = ?', [codigo])).stock;

beforeEach(async () => {
  mockDb = crearBaseDePrueba();
  await prepararBase(mockDb);
});

test('recorrido completo: primera vez, venta, cancelación y reabrir la app', async () => {
  let { vista, arbol } = await montar();

  // Primera vez: no hay usuarios, se pide crear al dueño (sin cuentas de fábrica)
  expect(vista.app.necesitaConfiguracion).toBe(true);
  expect(await vista.app.login('dueno@micasita.com', '1234')).toBe(false);
  let r;
  await act(async () => { r = await vista.app.crearDueno({ nombre: 'Rosa', email: 'rosa@tienda.com', pass: '1234' }); });
  expect(r).toMatch(/6 caracteres/);
  await act(async () => { r = await vista.app.crearDueno({ nombre: 'Rosa', email: 'rosa@tienda.com', pass: 'secreto1' }); });
  expect(r).toBeNull();
  expect(vista.app.user).toMatchObject({ nombre: 'Rosa', rol: 'dueño', esDueno: true });
  expect(vista.app.necesitaConfiguracion).toBe(false);
  const guardado = await mockDb.getFirstAsync('SELECT hash FROM usuarios');
  expect(guardado.hash).not.toContain('secreto1'); // la contraseña no se guarda tal cual

  // Registrar dos productos
  await act(async () => { expect(await vista.app.saveProduct(coca)).toBe(true); });
  await act(async () => { expect(await vista.app.saveProduct(galletas)).toBe(true); });
  expect(vista.app.products).toHaveLength(2);
  expect(vista.app.products.find((p) => p.codigo === '7501').clave).toBeTruthy();

  // Escanear: cada lectura entra directo a la cuenta; repetida en menos de 1.5 s se ignora
  let lectura;
  await act(async () => { lectura = vista.cobro.escanear('7501'); });
  expect(lectura.tipo).toBe('agregado');
  await act(async () => { lectura = vista.cobro.escanear('7501'); });
  expect(lectura.tipo).toBe('ignorado');
  await act(async () => { lectura = vista.cobro.escanear('9999'); });
  expect(lectura).toEqual({ tipo: 'noRegistrado', codigo: '9999' });
  expect(vista.cobro.aviso).toEqual({ tipo: 'noRegistrado', codigo: '9999' });
  await act(async () => { vista.cobro.escanear('7502'); });
  expect(vista.cobro.cuenta.map((i) => i.codigo)).toEqual(['7502', '7501']); // el último escaneado queda arriba

  // Cantidad escrita a mano y total
  await act(async () => { vista.cobro.fijarCantidad('7501', '4'); });
  expect(vista.app.total).toBe(4 * 18 + 15);

  // Cobrar: dos toques seguidos solo registran UNA venta
  await act(async () => { vista.cobro.setRecibido('100'); });
  expect(vista.cobro.cambio).toBe(13);
  let resultados;
  await act(async () => { resultados = await Promise.all([vista.cobro.cobrar('efectivo'), vista.cobro.cobrar('efectivo')]); });
  expect(resultados.filter(Boolean)).toHaveLength(1);
  expect(vista.app.sales).toHaveLength(1);
  expect((await mockDb.getFirstAsync('SELECT COUNT(*) AS n FROM ventas')).n).toBe(1);
  expect(vista.app.cart).toEqual([]);
  expect(vista.cobro.confirmacion).toMatchObject({ metodo: 'efectivo', total: 87, cambio: 13 });
  expect(await stock('7501')).toBe(6);
  expect(await stock('7502')).toBe(2);

  // Un empleado sí puede registrar productos nuevos, pero no cancelar ventas ni cambiar los existentes
  await act(async () => { r = await vista.app.addUser({ nombre: 'Luis', email: 'luis@tienda.com', pass: 'cajero123' }); });
  expect(r).toBeNull();
  await act(async () => { vista.app.logout(); });
  await act(async () => { expect(await vista.app.login('luis@tienda.com', 'mala')).toBe(false); });
  await act(async () => { expect(await vista.app.login('luis@tienda.com', 'cajero123')).toBe(true); });
  await act(async () => { await expect(vista.app.importProducts([])).rejects.toThrow(/permiso/); });
  await act(async () => { expect(await vista.app.saveProduct({ ...coca, venta: 99 })).toBe(false); }); // ya existía
  await act(async () => { expect(await vista.app.saveProduct({ ...galletas, codigo: '7503', nombre: 'Nueva' })).toBe(true); });
  const idVenta = vista.app.sales[0].id;
  await act(async () => { await vista.app.cancelSale(idVenta); });
  expect(vista.app.sales[0].cancelada).toBeUndefined();
  expect(await stock('7501')).toBe(6);

  // El dueño cancela: regresan las piezas
  await act(async () => { vista.app.logout(); });
  await act(async () => { await vista.app.login('rosa@tienda.com', 'secreto1'); });
  await act(async () => { await vista.app.cancelSale(idVenta); });
  expect(vista.app.sales[0].cancelada).toBe(true);
  expect(await stock('7501')).toBe(10);
  expect(await stock('7502')).toBe(3);

  // Cerrar la app por completo y volver a abrirla: todo sigue ahí, y hay que iniciar sesión otra vez
  await act(async () => { arbol.unmount(); });
  ({ vista, arbol } = await montar());
  expect(vista.app.user).toBeNull();
  expect(vista.app.necesitaConfiguracion).toBe(false);
  expect(vista.app.products).toHaveLength(3);
  expect(vista.app.users).toHaveLength(2);
  expect(vista.app.sales).toHaveLength(1);
  expect(vista.app.sales[0]).toMatchObject({ cancelada: true, total: 87 });
});

test('si la base falla al guardar, la venta NO se registra y la pantalla no cambia', async () => {
  let { vista } = await montar();
  await act(async () => { await vista.app.crearDueno({ nombre: 'Rosa', email: 'rosa@tienda.com', pass: 'secreto1' }); });
  await act(async () => { await vista.app.saveProduct(coca); });
  await act(async () => { vista.cobro.escanear('7501'); });

  const original = mockDb.withExclusiveTransactionAsync;
  mockDb.withExclusiveTransactionAsync = async () => { throw new Error('disco lleno'); };
  let venta;
  await act(async () => { venta = await vista.cobro.cobrar('tarjeta'); });
  mockDb.withExclusiveTransactionAsync = original;

  expect(venta).toBe(false);
  expect(vista.cobro.error).toMatch(/No se pudo registrar/);
  expect(vista.app.errorGuardado).toBe(true);
  expect(vista.app.sales).toEqual([]);
  expect(vista.app.cart).toHaveLength(1); // la cuenta sigue ahí para reintentar
  expect(await stock('7501')).toBe(10);

  await act(async () => { venta = await vista.cobro.cobrar('tarjeta'); }); // al reintentar sí se guarda
  expect(venta).toBe(true);
  expect(vista.app.errorGuardado).toBe(false);
  expect(await stock('7501')).toBe(9);
});

test('el dueño puede restaurar un respaldo sin perder a sus usuarios, y el respaldo no lleva contraseñas', async () => {
  let { vista } = await montar();
  await act(async () => { await vista.app.crearDueno({ nombre: 'Rosa', email: 'rosa@tienda.com', pass: 'secreto1' }); });
  await act(async () => { await vista.app.saveProduct(coca); });
  let copia;
  await act(async () => { copia = await vista.app.datosParaRespaldo(); });
  expect(Object.keys(copia).sort()).toEqual(['products', 'sales']);
  expect(JSON.stringify(copia)).not.toMatch(/hash|sal"/);
  await act(async () => { await vista.app.saveProduct(galletas); });
  await act(async () => { expect(await vista.app.restoreData(copia)).toBe(true); });
  expect(vista.app.products.map((p) => p.codigo)).toEqual(['7501']);
  expect(vista.app.user).not.toBeNull(); // sigue con la sesión iniciada
  expect(vista.app.users).toHaveLength(1);
});
