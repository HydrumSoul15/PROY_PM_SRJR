import { hayDueno, buscarUsuario, permisosDe, puedeEliminarUsuario, usuarioPublico, validarNuevoUsuario, validarPassword } from '../../src/model/usuarios';
import { normalizarDatos } from '../../src/model/respaldo';
import { PRODUCTOS_EJEMPLO as P } from '../fixtures/productos';

const dueno = { id: 'dueno', email: 'dueno@micasita.com', nombre: 'Dueño', rol: 'dueño', sal: 'sal-prueba', hash: 'hash-prueba' };
const empleado = { id: 'empleado', email: 'empleado@micasita.com', nombre: 'Empleado', rol: 'empleado', sal: 'otra-sal', hash: 'otro-hash' };
const U = [dueno, empleado];

describe('Usuarios', () => {
  test('el correo se busca sin importar mayúsculas ni espacios', () => {
    expect(buscarUsuario(U, ' Dueno@MiCasita.com ').id).toBe('dueno');
    expect(buscarUsuario(U, 'otro@x.com')).toBeNull();
  });
  test('los datos públicos no incluyen sal ni hash', () => {
    expect(Object.keys(usuarioPublico(dueno)).sort()).toEqual(['email', 'esDueno', 'id', 'nombre', 'rol']);
  });
  test('una lista vacía requiere configurar al dueño', () => {
    expect(hayDueno([])).toBe(false);
    expect(hayDueno([empleado])).toBe(false);
    expect(hayDueno(U)).toBe(true);
  });
  test('reglas para un empleado nuevo', () => {
    const ok = { nombre: 'Ana', email: 'ana@micasita.com', pass: '123456' };
    expect(validarNuevoUsuario(ok, U)).toBeNull();
    expect(validarNuevoUsuario({ ...ok, nombre: ' ' }, U)).toMatch(/nombre/);
    expect(validarNuevoUsuario({ ...ok, email: 'ana' }, U)).toMatch(/correo/);
    expect(validarNuevoUsuario({ ...ok, email: 'dueno@micasita.com' }, U)).toMatch(/Ya existe/);
    expect(validarNuevoUsuario({ ...ok, pass: '12' }, U)).toMatch(/6 caracteres/);
    expect(validarPassword('1234')).toMatch(/6 caracteres/);
    expect(validarPassword('123456')).toBeNull();
  });
  test('no se puede eliminar al dueño ni a uno mismo', () => {
    expect(puedeEliminarUsuario(U, 'empleado', dueno)).toBe(true);
    expect(puedeEliminarUsuario(U, 'dueno', empleado)).toBe(false);
    expect(puedeEliminarUsuario(U, 'empleado', empleado)).toBe(false);
  });
});

describe('Permisos', () => {
  test('el dueño puede todo', () => {
    expect(Object.values(permisosDe(dueno)).every(Boolean)).toBe(true);
  });
  test('el empleado no puede nada de lo restringido', () => {
    expect(Object.values(permisosDe(empleado)).every((v) => v === false)).toBe(true);
  });
});

describe('Respaldo', () => {
  const venta = { id: 1, fecha: new Date().toISOString(), total: 10, ganancia: 2, metodo: 'efectivo', items: [] };
  test('acepta datos correctos sin agregar usuarios', () => {
    const d = normalizarDatos({ products: P, sales: [venta] });
    expect(d.users).toBeUndefined();
    expect(d.products).toHaveLength(P.length);
  });
  test('ignora las credenciales de un respaldo', () => {
    expect(normalizarDatos({ products: P, sales: [], users: U })).toEqual({ products: P, sales: [] });
  });
  test('rechaza archivos dañados o equivocados', () => {
    expect(normalizarDatos(null)).toBeNull();
    expect(normalizarDatos({ products: 'x', sales: [] })).toBeNull();
    expect(normalizarDatos({ products: [{ codigo: 1 }], sales: [] })).toBeNull();
    expect(normalizarDatos({ products: P, sales: [{ id: 'x' }] })).toBeNull();
  });
});
