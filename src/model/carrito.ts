import type { Producto, ItemCarrito } from './tipos';
// MODEL · Carrito (la cuenta que se está cobrando)
// Funciones puras: reciben el carrito y devuelven uno nuevo

// El producto que acabas de agregar sube al principio de la lista, para verlo sin buscarlo
export const agregarAlCarrito = (carrito: ItemCarrito[], p: Producto) => {
  const actual = carrito.find((i) => i.codigo === p.codigo);
  const item = actual ? { ...actual, cant: actual.cant + 1 } : { ...p, cant: 1 };
  return [item, ...carrito.filter((i) => i.codigo !== p.codigo)];
};

// d = +1 o -1; si la cantidad llega a 0, el producto sale de la cuenta
export const cambiarCantidad = (carrito: ItemCarrito[], codigo: string, d: number) =>
  carrito.map((i) => (i.codigo === codigo ? { ...i, cant: i.cant + d } : i)).filter((i) => i.cant > 0);

// Escribir la cantidad a mano (ej. 12 piezas). Un valor vacío o menor a 1 quita el producto de la cuenta
export const fijarCantidad = (carrito: ItemCarrito[], codigo: string, n: string | number) => {
  const cant = Math.floor(Number(n));
  return carrito.map((i) => (i.codigo === codigo ? { ...i, cant: isNaN(cant) ? 0 : cant } : i)).filter((i) => i.cant > 0);
};

// Artículo sin código de barras (pan, tortillas...): se cobra por monto y no mueve el inventario
export const PREFIJO_LIBRE = 'LIBRE-';
export const esArticuloLibre = (i: Pick<Producto, "codigo">) => String(i.codigo).startsWith(PREFIJO_LIBRE);
export const crearArticuloLibre = (concepto: string, monto: number, id = Date.now()): Producto => ({
  codigo: `${PREFIJO_LIBRE}${id}`,
  nombre: String(concepto ?? '').trim() || 'Artículo sin código',
  venta: monto,
  compra: 0,
  stock: 0,
});

export const totalCarrito = (carrito: ItemCarrito[]) => carrito.reduce((s, i) => s + i.venta * i.cant, 0);
// Los artículos libres no tienen costo conocido: no cuentan en la ganancia
export const gananciaCarrito = (carrito: ItemCarrito[]) =>
  carrito.reduce((s, i) => s + (esArticuloLibre(i) ? 0 : (i.venta - i.compra) * i.cant), 0);

// Agrega a cada producto de la cuenta cuántas piezas hay realmente y si se pide más de lo que existe
export const conAvisosDeExistencias = (carrito: ItemCarrito[], productos: Producto[]) =>
  carrito.map((i) => {
    if (esArticuloLibre(i)) return { ...i, disponible: null, excede: false };
    const p = productos.find((x) => x.codigo === i.codigo);
    const disponible = p ? p.stock : 0;
    return { ...i, disponible, excede: i.cant > disponible };
  });
