import type { Producto, ItemCarrito, MetodoPago, Venta } from './tipos';
// MODEL · Venta
import { esArticuloLibre, gananciaCarrito, totalCarrito, PREFIJO_LIBRE } from './carrito';
import { redondear } from './cobro';

// "productos" sirve para anotar cuántas piezas se descontaron de verdad (nunca más de las que había)
export const crearVenta = ({ carrito, productos, metodo, usuario }: { carrito: ItemCarrito[]; productos?: Producto[]; metodo: MetodoPago; usuario?: string }): Venta => ({
  id: Date.now(),
  fecha: new Date().toISOString(),
  metodo,
  total: redondear(totalCarrito(carrito)),
  ganancia: redondear(gananciaCarrito(carrito)),
  items: carrito.map((i) => {
    const existencias = productos?.find((p) => p.codigo === i.codigo)?.stock;
    return {
      codigo: i.codigo,
      nombre: i.nombre,
      cant: i.cant,
      precio: i.venta,
      costo: i.compra ?? 0,
      descontado: esArticuloLibre(i) ? 0 : existencias === undefined ? i.cant : Math.min(i.cant, existencias),
    };
  }),
  usuario,
});

// Descuenta existencias automáticamente (nunca baja de 0)
export const descontarExistencias = (productos: Producto[], carrito: ItemCarrito[]) =>
  productos.map((p) => {
    const i = carrito.find((x) => x.codigo === p.codigo);
    return i ? { ...p, stock: Math.max(0, p.stock - i.cant) } : p;
  });

// Cancelar no borra la venta: la marca como cancelada para que quede constancia
export const cancelarVenta = (ventas: Venta[], id: number, fecha = new Date().toISOString()) =>
  ventas.map((v) => (v.id === id && !v.cancelada ? { ...v, cancelada: true, fechaCancelacion: fecha } : v));

// Regresan al inventario solo las piezas que se descontaron (si el producto sigue existiendo)
export const devolverExistencias = (productos: Producto[], venta: Venta) =>
  productos.map((p) => {
    const i = venta.items.find((x) => x.codigo === p.codigo);
    return i ? { ...p, stock: p.stock + (i.descontado ?? i.cant) } : p;
  });

// Periodos que se pueden consultar en Ventas
export const PERIODOS = [
  { id: 'hoy', etiqueta: 'Hoy', titulo: 'Vendido hoy', dias: 1 },
  { id: 'semana', etiqueta: '7 días', titulo: 'Vendido en los últimos 7 días', dias: 7 },
  { id: 'mes', etiqueta: '30 días', titulo: 'Vendido en los últimos 30 días', dias: 30 },
];

// Medianoche (hora local) del primer día del periodo
export const inicioDePeriodo = (dias: number, ahora = new Date()) => {
  const inicio = new Date(ahora);
  inicio.setHours(0, 0, 0, 0);
  inicio.setDate(inicio.getDate() - (dias - 1));
  return inicio;
};

export const ventasDelPeriodo = (ventas: Venta[], periodoId: string) => {
  const p = PERIODOS.find((x) => x.id === periodoId) ?? PERIODOS[0];
  const inicio = inicioDePeriodo(p.dias);
  return ventas.filter((v) => new Date(v.fecha) >= inicio);
};
export const ventasDeHoy = (ventas: Venta[]) => ventasDelPeriodo(ventas, 'hoy');

// Totales: las ventas canceladas no cuentan
export const resumenDeVentas = (ventas: Venta[]) => {
  const validas = ventas.filter((v) => !v.cancelada);
  const suma = (lista: Venta[]) => lista.reduce((s, v) => s + v.total, 0);
  const total = suma(validas);
  const efectivo = suma(validas.filter((v) => v.metodo === 'efectivo'));
  return {
    cantidad: validas.length,
    total,
    ganancia: validas.reduce((s, v) => s + v.ganancia, 0),
    efectivo,
    tarjeta: total - efectivo,
  };
};

// Los productos que más piezas salieron (sin contar ventas canceladas ni artículos libres)
export const productosMasVendidos = (ventas: Venta[], limite = 5) => {
  const porCodigo = new Map<string, { codigo: string; nombre: string; piezas: number }>();
  ventas
    .filter((v) => !v.cancelada)
    .forEach((v) =>
      v.items.forEach((i) => {
        if (String(i.codigo).startsWith(PREFIJO_LIBRE)) return;
        const previo = porCodigo.get(i.codigo) ?? { codigo: i.codigo, nombre: i.nombre, piezas: 0 };
        porCodigo.set(i.codigo, { ...previo, nombre: i.nombre, piezas: previo.piezas + i.cant });
      })
    );
  return [...porCodigo.values()].sort((a, b) => b.piezas - a.piezas || a.nombre.localeCompare(b.nombre)).slice(0, limite);
};
