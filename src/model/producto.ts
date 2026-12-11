import type { Producto, FilaExcel, NivelStock, FormularioProducto } from './tipos';
// MODEL · Producto
// Datos de ejemplo y reglas de negocio de los productos (sin nada de pantalla ni de almacenamiento)

export const STOCK_BAJO = 5; // menos de 5 piezas = "por surtir"
export const esStockBajo = (p: Pick<Producto, "stock">) => p.stock < STOCK_BAJO;
export const productosBajos = (lista: Producto[]) => lista.filter(esStockBajo);
export const buscarPorCodigo = (lista: Producto[], c: string) => lista.find((p) => p.codigo === String(c).trim());

export const sinAcentos = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '');

// Clave interna: iniciales de Categoría + Tipo + Presentación y un consecutivo
// Ej.: Comida · Frituras · Bolsa Pequeña  ->  CFBP1, CFBP2, ...
export const generarClave = (p: Pick<Producto, "categoria" | "tipo" | "presentacion">, lista: Producto[]) => {
  const prefijo =
    [p.categoria, p.tipo, p.presentacion].join(' ').split(/\s+/).filter(Boolean)
      .map((w) => sinAcentos(w)[0].toUpperCase()).join('') || 'P';
  const usados = lista
    .filter((x) => x.clave && x.clave.startsWith(prefijo))
    .map((x) => parseInt(x.clave.slice(prefijo.length)))
    .filter((n) => !isNaN(n));
  return prefijo + ((usados.length ? Math.max(...usados) : 0) + 1);
};

// Agrega el producto a la lista, o lo actualiza si ya existe el código de barras
export const guardarProducto = (lista: Producto[], p: Producto) => {
  const prod = p.clave ? p : { ...p, clave: generarClave(p, lista) };
  return lista.some((x) => x.codigo === prod.codigo)
    ? lista.map((x) => (x.codigo === prod.codigo ? prod : x))
    : [...lista, prod];
};

// Importar productos desde las filas de un Excel/CSV
// (columnas: codigo, nombre, categoria, tipo, presentacion, compra, venta, stock)
// En un producto que ya existe solo se cambian las columnas que vienen con dato: una columna ausente o
// una celda vacía deja el valor como estaba (así un archivo parcial no pone en 0 el stock ni el costo).
export const importarFilas = (productos: Producto[], filas: FilaExcel[]) => {
  const norm = (t: unknown) => sinAcentos(String(t)).toLowerCase().trim();
  const num = (v: unknown) => parseFloat(String(v).replace(/[^0-9.]/g, '')) || 0;
  const txt = (v: unknown) => String(v ?? '').trim();
  const lista = [...productos];
  let nuevos = 0, actualizados = 0, omitidos = 0;
  filas.forEach((fila) => {
    const r: FilaExcel = {};
    Object.keys(fila).forEach((k) => (r[norm(k)] = fila[k]));
    const codigo = txt(r.codigo), nombre = txt(r.nombre);
    if (!codigo || !nombre) { omitidos++; return; }
    const hay = (k: string) => txt(r[k]) !== '';
    const campos: Partial<Producto> & Pick<Producto, "codigo" | "nombre"> = { codigo, nombre };
    (['categoria', 'tipo', 'presentacion'] as const).forEach((k) => { if (hay(k)) campos[k] = txt(r[k]); });
    (['compra', 'venta'] as const).forEach((k) => { if (hay(k)) campos[k] = num(r[k]); });
    if (hay('stock')) campos.stock = Math.round(num(r.stock));
    const i = lista.findIndex((x) => x.codigo === codigo);
    if (i >= 0) {
      const prod = { ...lista[i], ...campos };
      lista[i] = { ...prod, clave: prod.clave || generarClave(prod, lista) };
      actualizados++;
    } else {
      const prod = { categoria: '', tipo: '', presentacion: '', compra: 0, venta: 0, stock: 0, ...campos };
      lista.push({ ...prod, clave: generarClave(prod, lista) });
      nuevos++;
    }
  });
  return { lista, nuevos, actualizados, omitidos };
};

// ---- Búsqueda, estado de existencias y captura de productos ----
const plano = (t: string) => sinAcentos(t).toLowerCase();

// Busca por nombre, código de barras, clave, categoría o tipo (sin importar acentos ni mayúsculas)
export const filtrarProductos = (productos: Producto[], texto: string, soloBajos: boolean) => {
  const q = plano(texto);
  return productos.filter(
    (p) => plano(`${p.nombre} ${p.codigo} ${p.clave ?? ''} ${p.categoria ?? ''} ${p.tipo ?? ''}`).includes(q) && (!soloBajos || esStockBajo(p))
  );
};

// 'agotado' | 'bajo' | 'ok': las vistas deciden colores y textos según este nivel
export const nivelDeStock = (p: Producto): NivelStock => (p.stock === 0 ? 'agotado' : esStockBajo(p) ? 'bajo' : 'ok');

// Datos iniciales del formulario (todo como texto, porque así se escribe)
export const formularioDeProducto = (base: Producto | undefined, codigo: string, esCopia: boolean): FormularioProducto => ({
  codigo: codigo || '',
  nombre: base?.nombre ?? '',
  categoria: base?.categoria ?? '',
  tipo: base?.tipo ?? '',
  presentacion: base?.presentacion ?? '',
  compra: String(base?.compra ?? ''),
  venta: String(base?.venta ?? ''),
  stock: esCopia ? '' : String(base?.stock ?? ''),
  foto: esCopia ? '' : base?.foto ?? '',
});

// Regla: código, nombre y precio de venta son obligatorios; el código no se puede repetir; nada puede ser negativo
export const validarProducto = (f: FormularioProducto, productos: Producto[], esNuevo: boolean) => {
  if (!f.codigo.trim() || !f.nombre.trim() || isNaN(parseFloat(f.venta)))
    return { titulo: 'Faltan datos', mensaje: 'Código, nombre y precio de venta son obligatorios.' };
  const negativo = [f.venta, f.compra, f.stock].some((v) => String(v ?? '').trim() !== '' && parseFloat(v) < 0);
  if (negativo)
    return { titulo: 'Dato no válido', mensaje: 'Los precios y las existencias no pueden ser negativos.' };
  if (esNuevo && buscarPorCodigo(productos, f.codigo))
    return { titulo: 'Código repetido', mensaje: 'Ya existe un producto con ese código de barras.' };
  return null;
};

// Convierte el texto del formulario en un producto con números; la clave se genera sola si no hay
export const productoDesdeFormulario = (f: FormularioProducto, clave?: string): Producto => ({
  codigo: f.codigo.trim(),
  nombre: f.nombre.trim(),
  categoria: f.categoria.trim(),
  tipo: f.tipo.trim(),
  presentacion: f.presentacion.trim(),
  foto: f.foto,
  clave,
  compra: parseFloat(f.compra) || 0,
  venta: parseFloat(f.venta),
  stock: parseInt(f.stock) || 0,
});
