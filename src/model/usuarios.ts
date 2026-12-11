import type { Usuario, UsuarioPublico, NuevoUsuario, IntentosLogin } from './tipos';
// MODEL · Usuarios y permisos
// Las contraseñas nunca se guardan: solo su "hash" (resultado de mezclarla con una sal propia de cada usuario).
// La app no trae cuentas de fábrica: la primera vez se crea la cuenta del dueño y él da de alta a los empleados.

export const MIN_PASSWORD = 6;

export const buscarUsuario = (lista: Usuario[], email: string) => lista.find((u) => u.email === email.trim().toLowerCase()) ?? null;
export const hayDueno = (lista: Usuario[]) => lista.some((u) => u.rol === 'dueño');

// Lo único que las pantallas pueden ver de un usuario (sin sal ni hash)
export const usuarioPublico = ({ id, email, nombre, rol }: Usuario): UsuarioPublico => ({ id, email, nombre, rol, esDueno: rol === 'dueño' });

// Devuelven el texto del error, o null si todo está bien
export const validarPassword = (pass: string) =>
  pass.length < MIN_PASSWORD ? `La contraseña debe tener al menos ${MIN_PASSWORD} caracteres.` : null;
export const validarNuevoUsuario = ({ nombre, email, pass }: NuevoUsuario, lista: Usuario[]) => {
  if (!nombre.trim()) return 'Escribe el nombre.';
  if (!/^\S+@\S+\.\S+$/.test(email.trim())) return 'Escribe un correo válido.';
  if (buscarUsuario(lista, email)) return 'Ya existe un usuario con ese correo.';
  return validarPassword(pass);
};

// No se puede eliminar al dueño ni a uno mismo
export const puedeEliminarUsuario = (lista: Usuario[], id: string, actual: UsuarioPublico | Usuario) => {
  const u = lista.find((x) => x.id === id);
  return !!u && u.rol !== 'dueño' && u.id !== actual.id;
};

// Qué puede hacer cada rol. Es la única regla de permisos de la app: las demás capas solo la consultan.
export const permisosDe = (usuario: Pick<Usuario, "rol">) => {
  const dueno = usuario.rol === 'dueño';
  return {
    verCostos: dueno,          // precio de compra y ganancia por pieza
    verVentas: dueno,          // pestaña Ventas y resumen del día
    cancelarVentas: dueno,
    editarProductos: dueno,    // cambiar un producto que ya existe
    eliminarProductos: dueno,
    importarExcel: dueno,
    gestionarUsuarios: dueno,  // pestaña Ajustes: usuarios y respaldo
    respaldar: dueno,
  };
};

// ---- Bloqueo temporal por intentos fallidos al iniciar sesión ----
export const MAX_INTENTOS = 5;
export const ESPERA_MS = 30000;
export const SIN_INTENTOS = { intentos: 0, bloqueadoHasta: 0 };

export const segundosDeEspera = (estado: IntentosLogin, ahora: number) => Math.max(0, Math.ceil((estado.bloqueadoHasta - ahora) / 1000));
export const despuesDeFallar = (estado: IntentosLogin, ahora: number) => {
  const intentos = estado.intentos + 1;
  return intentos >= MAX_INTENTOS ? { intentos: 0, bloqueadoHasta: ahora + ESPERA_MS } : { ...estado, intentos };
};
