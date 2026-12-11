import type { Producto, Usuario, UsuarioPublico, Venta, ItemCarrito, NuevoUsuario, MetodoPago, FilaExcel, Respaldo } from '../model/tipos';
// VIEWMODEL · Estado compartido de toda la app
// Guarda el estado que las vistas "observan" (usuario, productos, ventas, usuarios, cuenta) y recibe las
// acciones del usuario. Para decidir usa el Model; para guardar, el Repositorio (SQLite).
// Regla de oro: primero se guarda en la base y, solo si salió bien, cambia lo que ve la pantalla.
// Así lo que se ve en la app siempre es lo que de verdad quedó guardado.
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  buscarUsuario, hayDueno, permisosDe, puedeEliminarUsuario, usuarioPublico, validarNuevoUsuario, validarPassword,
} from '../model/usuarios';
import { buscarPorCodigo, guardarProducto, importarFilas, productosBajos } from '../model/producto';
import { agregarAlCarrito, cambiarCantidad, crearArticuloLibre, fijarCantidad, totalCarrito } from '../model/carrito';
import {
  cancelarVenta, crearVenta, descontarExistencias, devolverExistencias, inicioDePeriodo, ventasDeHoy,
} from '../model/venta';
import { abrirBase } from '../model/repository/basedatos';
import { crearRepositorio } from '../model/repository/datos';
import { generarSal, hashear } from '../model/repository/seguridad';

const Ctx = createContext<ReturnType<typeof useEstadoApp>["value"] | null>(null);
export const useAppViewModel = () => {
  const contexto = useContext(Ctx);
  if (!contexto) throw new Error("AppViewModelProvider no está disponible");
  return contexto;
};

const DIAS_EN_MEMORIA = 30; // la app muestra hasta 30 días de ventas; las más viejas siguen en la base y en el respaldo

// Estado de React + una copia siempre al día (ref), para que dos toques muy seguidos nunca lean datos viejos
const useEstado = <T,>(inicial: T) => {
  const ref = useRef(inicial);
  const [valor, setValor] = useState(inicial);
  const poner = useCallback((x: T | ((actual: T) => T)) => {
    ref.current = typeof x === 'function' ? (x as (actual: T) => T)(ref.current) : x;
    setValor(ref.current);
  }, []);
  return [valor, poner, ref] as const;
};

// "fallback" se muestra mientras abre la base; "renderError(reintentar)" si no pudo abrirla
function useEstadoApp() {
  const repo = useRef<ReturnType<typeof crearRepositorio> | null>(null);
  const [fase, setFase] = useState('cargando'); // 'cargando' | 'listo' | 'error'
  const [user, setUser] = useState<UsuarioPublico | null>(null);
  const [products, setProducts, productsRef] = useEstado<Producto[]>([]);
  const [sales, setSales, salesRef] = useEstado<Venta[]>([]);
  const [users, setUsers, usersRef] = useEstado<Usuario[]>([]);
  const [cart, setCart, cartRef] = useEstado<ItemCarrito[]>([]);
  const [ventasGuardadas, setVentasGuardadas] = useState(0);
  const [errorGuardado, setErrorGuardado] = useState(false);
  const ocupado = useRef(false);
  const permisos = user ? permisosDe(user) : null;

  const iniciar = useCallback(async () => {
    setFase('cargando');
    try {
      const db = await abrirBase();
      repo.current = crearRepositorio(db);
      const d = await repo.current.cargarTodo(inicioDePeriodo(DIAS_EN_MEMORIA).toISOString());
      setProducts(d.products);
      setSales(d.sales);
      setUsers(d.users);
      setVentasGuardadas(d.totalVentas);
      setFase('listo');
    } catch (e) {
      setFase('error'); // nunca se muestran datos de ejemplo encima de datos que no se pudieron leer
    }
  }, [setProducts, setSales, setUsers]);
  useEffect(() => { iniciar(); }, [iniciar]);

  // Ejecuta una escritura en la base; si falla, enciende el aviso y devuelve false
  const guardar = async (escritura: (r: ReturnType<typeof crearRepositorio>) => Promise<unknown>) => {
    try {
      await escritura(repo.current);
      setErrorGuardado(false);
      return true;
    } catch (e) {
      setErrorGuardado(true);
      return false;
    }
  };

  // ---- Sesión ----
  const necesitaConfiguracion = fase === 'listo' && !hayDueno(users);
  const login = async (email: string, pass: string) => {
    const u = buscarUsuario(usersRef.current, email);
    if (!u || (await hashear(pass, u.sal)) !== u.hash) return false;
    setUser(usuarioPublico(u));
    return true;
  };
  const logout = () => { setUser(null); setCart([]); };
  // Primera vez que se abre la app: se crea la cuenta del dueño y se entra con ella
  const crearDueno = async ({ nombre, email, pass }: NuevoUsuario) => {
    if (hayDueno(usersRef.current)) return 'Ya existe la cuenta del dueño.';
    const error = validarNuevoUsuario({ nombre, email, pass }, usersRef.current);
    if (error) return error;
    const sal = generarSal();
    const u: Usuario = { id: `u${Date.now()}`, email: email.trim().toLowerCase(), nombre: nombre.trim(), rol: 'dueño', sal, hash: await hashear(pass, sal) };
    if (!(await guardar((r) => r.guardarUsuario(u)))) return 'No se pudo guardar la cuenta. Intenta de nuevo.';
    setUsers((l) => [...l, u]);
    setUser(usuarioPublico(u));
    return null;
  };

  // ---- Productos ----
  const findByCode = (c: string) => buscarPorCodigo(productsRef.current, c);
  const saveProduct = async (p: Producto) => {
    const yaExiste = productsRef.current.some((x) => x.codigo === p.codigo);
    if (yaExiste && !permisos?.editarProductos) return false; // el empleado solo puede registrar productos nuevos
    const completo = guardarProducto(productsRef.current, p).find((x) => x.codigo === p.codigo); // ya con su clave
    if (!(await guardar((r) => r.guardarProducto(completo)))) return false;
    setProducts((l) => guardarProducto(l, completo));
    return true;
  };
  const deleteProduct = async (c: string) => {
    if (!permisos?.eliminarProductos) return false;
    if (!(await guardar((r) => r.eliminarProducto(c)))) return false;
    setProducts((l) => l.filter((x) => x.codigo !== c));
    return true;
  };
  const importProducts = async (filas: FilaExcel[]) => {
    if (!permisos?.importarExcel) throw new Error('No tienes permiso para importar productos.');
    const { lista, nuevos, actualizados, omitidos } = importarFilas(productsRef.current, filas);
    if (!(await guardar((r) => r.guardarProductos(lista)))) throw new Error('No se pudo guardar. No se cambió nada.');
    setProducts(lista);
    return { nuevos, actualizados, omitidos };
  };

  // ---- Cuenta y ventas ----
  const addToCart = (p: Producto) => setCart((c) => agregarAlCarrito(c, p));
  const addFreeItem = (concepto: string, monto: number) => setCart((c) => agregarAlCarrito(c, crearArticuloLibre(concepto, monto)));
  const changeQty = (codigo: string, d: number) => setCart((c) => cambiarCantidad(c, codigo, d));
  const setQty = (codigo: string, n: string | number) => setCart((c) => fijarCantidad(c, codigo, n));
  const total = totalCarrito(cart);
  // Devuelve la venta registrada, o null si no se pudo (o si ya hay un cobro en curso: evita cobrar dos veces)
  const checkout = async (metodo: MetodoPago) => {
    if (ocupado.current || cartRef.current.length === 0) return null;
    ocupado.current = true;
    try {
      const carrito = cartRef.current;
      const venta = crearVenta({ carrito, productos: productsRef.current, metodo, usuario: user.nombre });
      if (!(await guardar((r) => r.registrarVenta(venta)))) return null;
      setSales((s) => [venta, ...s]);
      setProducts((l) => descontarExistencias(l, carrito));
      setVentasGuardadas((n) => n + 1);
      setCart([]);
      return venta;
    } finally {
      ocupado.current = false;
    }
  };
  const cancelSale = async (id: number) => {
    if (!permisos?.cancelarVentas) return;
    const venta = salesRef.current.find((v) => v.id === id);
    if (!venta || venta.cancelada) return;
    const fecha = new Date().toISOString();
    if (!(await guardar((r) => r.cancelarVenta(id, fecha)))) return;
    setSales((l) => cancelarVenta(l, id, fecha));
    setProducts((l) => devolverExistencias(l, venta));
  };

  // ---- Usuarios y respaldo (solo dueño). Las acciones con contraseña devuelven el texto del error, o null si salió bien ----
  const addUser = async (datos: NuevoUsuario) => {
    if (!permisos?.gestionarUsuarios) return 'No tienes permiso para esto.';
    const error = validarNuevoUsuario(datos, usersRef.current);
    if (error) return error;
    const sal = generarSal();
    const u: Usuario = { id: `u${Date.now()}`, email: datos.email.trim().toLowerCase(), nombre: datos.nombre.trim(), rol: 'empleado', sal, hash: await hashear(datos.pass, sal) };
    if (!(await guardar((r) => r.guardarUsuario(u)))) return 'No se pudo guardar el usuario. Intenta de nuevo.';
    setUsers((l) => [...l, u]);
    return null;
  };
  const changePassword = async (id: string, nueva: string) => {
    if (!permisos?.gestionarUsuarios) return 'No tienes permiso para esto.';
    const error = validarPassword(nueva);
    if (error) return error;
    const actual = usersRef.current.find((u) => u.id === id);
    if (!actual) return 'No se encontró el usuario.';
    const sal = generarSal();
    const u = { ...actual, sal, hash: await hashear(nueva, sal) };
    if (!(await guardar((r) => r.guardarUsuario(u)))) return 'No se pudo guardar la contraseña. Intenta de nuevo.';
    setUsers((l) => l.map((x) => (x.id === id ? u : x)));
    return null;
  };
  const removeUser = async (id: string) => {
    if (!permisos?.gestionarUsuarios || !puedeEliminarUsuario(usersRef.current, id, user)) return;
    if (!(await guardar((r) => r.eliminarUsuario(id)))) return;
    setUsers((l) => l.filter((u) => u.id !== id));
  };
  // El respaldo lleva todos los productos y todas las ventas (no solo los 30 días en pantalla), sin usuarios
  const datosParaRespaldo = () => repo.current.exportarTodo();
  const restoreData = async (datos: Respaldo) => {
    if (!permisos?.respaldar) return false;
    if (!(await guardar((r) => r.reemplazarProductosYVentas(datos)))) return false;
    const desde = inicioDePeriodo(DIAS_EN_MEMORIA);
    setProducts(datos.products);
    setSales(datos.sales.filter((v) => new Date(v.fecha) >= desde).sort((a, b) => (a.fecha < b.fecha ? 1 : -1)));
    setVentasGuardadas(datos.sales.length);
    setCart([]);
    return true;
  };

  // ---- Estado derivado que las vistas observan ----
  const lowStock = productosBajos(products);
  const salesToday = ventasDeHoy(sales);

  return { fase, iniciar, value: {
        user, permisos, login, logout, necesitaConfiguracion, crearDueno,
        products, findByCode, saveProduct, deleteProduct, importProducts,
        cart, addToCart, addFreeItem, changeQty, setQty, total, checkout,
        sales, salesToday, cancelSale,
        users, addUser, changePassword, removeUser, datosParaRespaldo, restoreData, ventasGuardadas,
        lowStock, errorGuardado,
      } };
}

interface ProviderProps { children: React.ReactNode; fallback?: React.ReactNode; renderError?: (reintentar: () => Promise<void>) => React.ReactNode }
export function AppViewModelProvider({ children, fallback = null, renderError = () => null }: ProviderProps) {
  const { fase, iniciar, value } = useEstadoApp();
  return (
    <Ctx.Provider value={value}>
      {fase === 'listo' ? children : fase === 'error' ? renderError(iniciar) : fallback}
    </Ctx.Provider>
  );
}
