import type { Producto, MetodoPago } from '../model/tipos';
export type AvisoCobro = { tipo: 'agregado'; texto: string; codigo?: never } | { tipo: 'noRegistrado'; codigo: string; texto?: never };
// VIEWMODEL · Cobro
// Es la pantalla donde se hace la venta completa: escanear (o buscar por nombre) → cuenta → cobrar.
// Aquí viven las reglas de rapidez: cada lectura se agrega directo a la cuenta, sin pasar por otra pantalla,
// y se mide cuánto tardó la venta para poder comprobar la meta de 15 a 20 segundos.
import { useEffect, useRef, useState } from 'react';
import { conAvisosDeExistencias } from '../model/carrito';
import { calcularCobro, opcionesDeEfectivo } from '../model/cobro';
import { filtrarProductos } from '../model/producto';
import { useAppViewModel } from './AppViewModel';

const MISMO_CODIGO_MS = 1500; // la cámara lee el mismo código muchas veces seguidas: se ignora si se repite tan rápido
const MAX_RESULTADOS = 6;
const LIBRE_VACIO = { concepto: '', monto: '' };

export function useCartViewModel() {
  const { cart, products, total, changeQty, setQty, addToCart, addFreeItem, findByCode, checkout } = useAppViewModel();
  const [recibido, setRecibido] = useState('');
  const [otroMonto, setOtroMonto] = useState(false); // muestra el campo para escribir el efectivo recibido
  const [confirmacion, setConfirmacion] = useState<{ metodo: MetodoPago; total: number; cambio: number; segundos: number | null } | null>(null); // datos de la venta recién cobrada
  const [aviso, setAviso] = useState<AvisoCobro | null>(null); // { tipo: 'agregado', texto } | { tipo: 'noRegistrado', codigo }
  const [error, setError] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const [libre, setLibre] = useState<typeof LIBRE_VACIO | null>(null); // null, o { concepto, monto } mientras se captura un artículo sin código
  const ultima = useRef({ codigo: '', hora: 0 });
  const inicio = useRef<number | null>(null); // hora en que se agregó el primer producto de la venta en curso
  const temporizador = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // Si la cuenta se vacía (quitaron todo), la siguiente venta empieza su propio cronómetro
  useEffect(() => { if (cart.length === 0) inicio.current = null; }, [cart.length]);
  useEffect(() => () => clearTimeout(temporizador.current), []);

  const { importe, cambio, alcanza } = calcularCobro(total, recibido);
  const cuenta = conAvisosDeExistencias(cart, products); // cada producto trae "disponible" y "excede"

  // Cualquier producto nuevo en la cuenta: arranca el cronómetro, quita la confirmación anterior y avisa en pantalla
  const alAgregar = (p: Producto) => {
    if (!inicio.current) inicio.current = Date.now();
    addToCart(p);
    setConfirmacion(null);
    setError('');
    setAviso({ tipo: 'agregado', texto: p.nombre });
    clearTimeout(temporizador.current);
    temporizador.current = setTimeout(() => setAviso((a) => (a?.tipo === 'agregado' ? null : a)), 2000);
  };

  // Lectura de la cámara. La vista decide qué vibración o destello mostrar según el "tipo" que regresa.
  // Tipos: 'ignorado' | 'agregado' | 'noRegistrado'
  const escanear = (codigo: string) => {
    const c = String(codigo).trim();
    const ahora = Date.now();
    if (!c || (ultima.current.codigo === c && ahora - ultima.current.hora < MISMO_CODIGO_MS)) return { tipo: 'ignorado' };
    ultima.current = { codigo: c, hora: ahora };
    const p = findByCode(c);
    if (!p) {
      setAviso({ tipo: 'noRegistrado', codigo: c });
      return { tipo: 'noRegistrado', codigo: c };
    }
    alAgregar(p);
    return { tipo: 'agregado', producto: p };
  };

  // ---- Buscar por nombre (o escribir el código a mano) ----
  const resultados = busqueda.trim().length >= 2 ? filtrarProductos(products, busqueda, false).slice(0, MAX_RESULTADOS) : [];
  const agregarProducto = (p: Producto) => { alAgregar(p); setBusqueda(''); };
  const enviarBusqueda = () => {
    const exacto = findByCode(busqueda);
    if (exacto) return agregarProducto(exacto);
    if (resultados.length === 1) agregarProducto(resultados[0]);
  };

  // ---- Artículo sin código de barras (pan, tortillas...) ----
  const abrirLibre = () => { setLibre(LIBRE_VACIO); setBusqueda(''); };
  const cerrarLibre = () => setLibre(null);
  const cambiarLibre = (k: keyof typeof LIBRE_VACIO) => (v: string) => setLibre((l) => ({ ...l, [k]: v }));
  // Devuelve el texto del error, o null si se agregó
  const agregarLibre = () => {
    const monto = parseFloat(libre.monto);
    if (!(monto > 0)) return 'Escribe el precio del artículo.';
    if (!inicio.current) inicio.current = Date.now();
    addFreeItem(libre.concepto, monto);
    setConfirmacion(null);
    setLibre(null);
    return null;
  };

  // ---- Cobrar ----
  const cobrar = async (metodo: MetodoPago) => {
    const segundos = inicio.current ? Math.max(1, Math.round((Date.now() - inicio.current) / 1000)) : null;
    const cambioADevolver = metodo === 'efectivo' ? cambio : 0;
    const venta = await checkout(metodo);
    if (!venta) {
      setError('No se pudo registrar la venta. Intenta de nuevo.');
      return false;
    }
    setConfirmacion({ metodo, total: venta.total, cambio: cambioADevolver, segundos });
    setRecibido('');
    setOtroMonto(false);
    setError('');
    setAviso(null);
    inicio.current = null;
    return true;
  };

  return {
    cuenta,
    hayExceso: cuenta.some((i) => i.excede),
    importe,
    recibido,
    setRecibido,
    otroMonto,
    alternarOtroMonto: () => setOtroMonto((o) => !o),
    cambio,
    alcanza,
    opciones: opcionesDeEfectivo(importe),
    cambiarCantidad: changeQty,
    fijarCantidad: setQty,
    cobrar,
    error,
    confirmacion,
    cerrarConfirmacion: () => setConfirmacion(null),
    aviso,
    cerrarAviso: () => setAviso(null),
    escanear,
    busqueda,
    setBusqueda,
    resultados,
    agregarProducto,
    enviarBusqueda,
    libre,
    abrirLibre,
    cerrarLibre,
    cambiarLibre,
    agregarLibre,
  };
}
