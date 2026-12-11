import type { Respaldo } from './tipos';
// MODEL · Respaldo
// Revisa que un archivo de respaldo tenga la forma correcta antes de usarlo, para que un archivo dañado o
// equivocado no rompa la app. El respaldo NO lleva usuarios ni contraseñas: así el archivo se puede compartir
// por WhatsApp o Drive sin regalar los hashes. Al restaurar, los usuarios de este teléfono se quedan como están.

const esTexto = (v: unknown) => typeof v === 'string';
const esNumero = (v: unknown) => typeof v === 'number' && !isNaN(v);

const esProducto = (p: any) => !!p && esTexto(p.codigo) && esTexto(p.nombre) && esNumero(p.venta) && esNumero(p.compra) && esNumero(p.stock);
const esItem = (i: any) => !!i && esTexto(i.codigo) && esTexto(i.nombre) && esNumero(i.cant);
const esVenta = (v: any) =>
  !!v && esNumero(v.id) && esTexto(v.fecha) && esNumero(v.total) && esNumero(v.ganancia) &&
  (v.metodo === 'efectivo' || v.metodo === 'tarjeta') && Array.isArray(v.items) && v.items.every(esItem);

// Devuelve { products, sales } listo para usar, o null si el archivo no sirve.
export const normalizarDatos = (d: any): Respaldo | null => {
  if (!d || !Array.isArray(d.products) || !Array.isArray(d.sales)) return null;
  if (!d.products.every(esProducto) || !d.sales.every(esVenta)) return null;
  return { products: d.products, sales: d.sales };
};
