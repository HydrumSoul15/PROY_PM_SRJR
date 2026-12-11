// Tipos compartidos del modelo de Mi Casita.
export interface Producto {
  codigo: string;
  nombre: string;
  categoria?: string;
  tipo?: string;
  presentacion?: string;
  clave?: string;
  foto?: string;
  compra: number;
  venta: number;
  stock: number;
}
export interface ItemCarrito extends Producto { cant: number }
export interface ItemVenta {
  codigo: string;
  nombre: string;
  cant: number;
  precio?: number;
  costo?: number;
  descontado?: number;
}
export type MetodoPago = 'efectivo' | 'tarjeta';
export interface Venta {
  id: number;
  fecha: string;
  metodo: MetodoPago;
  total: number;
  ganancia: number;
  items: ItemVenta[];
  usuario?: string;
  cancelada?: boolean;
  fechaCancelacion?: string;
}
export type Rol = 'dueño' | 'empleado';
export interface UsuarioPublico { id: string; email: string; nombre: string; rol: Rol; esDueno: boolean }
export interface Usuario extends Omit<UsuarioPublico, 'esDueno'> { sal: string; hash: string }
export interface NuevoUsuario { nombre: string; email: string; pass: string }
export interface Respaldo { products: Producto[]; sales: Venta[] }
export interface FormularioProducto {
  codigo: string; nombre: string; categoria: string; tipo: string; presentacion: string;
  compra: string; venta: string; stock: string; foto: string;
}
export type NivelStock = 'agotado' | 'bajo' | 'ok';
export type FilaExcel = Record<string, unknown>;
export interface IntentosLogin { intentos: number; bloqueadoHasta: number }
export interface DetalleParams { codigo: string; nuevo?: boolean; copiaDe?: string }
