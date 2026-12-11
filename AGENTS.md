# Mi Casita — punto de venta e inventario (Expo / React Native)

App móvil para Abarrotes "Mi Casita". Funciona sin internet: los datos se guardan en el teléfono, en una base SQLite (`micasita.db`).

## Antes de tocar APIs de Expo o React Native

Expo cambia entre versiones. Lee la versión de `expo` en `package.json` y consulta la documentación de esa
versión (`https://docs.expo.dev/versions/v<major>.0.0/`) en lugar de confiar en la memoria.

## Comandos

```bash
npx expo install <paquete>   # SIEMPRE en lugar de npm install: elige la versión compatible con el SDK
npx expo start -c            # arrancar con la caché limpia
npx expo-doctor              # revisar dependencias y configuración
npx jest                     # pruebas (carpeta tests/): modelo, repositorio SQLite y ViewModels
```

No ejecutes `npm audit fix --force`: puede subir paquetes a versiones incompatibles con el SDK.

## Navegación

Se usa **React Navigation** (stack + pestañas), definida en `App.tsx`. No se usa Expo Router: no crear la carpeta `src/app/`.

## Arquitectura: MVVM (Modelo – Vista – VistaModelo)

```
src/
├── model/        datos y reglas del negocio (sin pantallas, sin React)
│   └── repository/   único lugar que toca SQLite, archivos, fotos, Excel, cámara de fotos y cifrado
│       ├── esquema.ts     tablas y actualizaciones de SQLite (PRAGMA user_version)
│       ├── basedatos.ts   abre micasita.db
│       └── datos.ts       todo el SQL de la app (productos, ventas, usuarios, respaldo)
├── viewmodel/    estado que la vista observa + acciones del usuario (un hook por pantalla + AppViewModel compartido)
└── view/         pantallas y estilos (solo dibujan y avisan al ViewModel)
    ├── screens/
    ├── theme.ts      colores y sombra
    └── formato.ts    textos y colores para mostrar (pesos, fechas, existencias)
```

Reglas de dependencia (se pueden comprobar con búsquedas de texto):

1. **Vista → VistaModelo**, nunca a `model/` ni a la base de datos.
2. **VistaModelo → Modelo**; no importa `react-native` ni componentes, y no usa `Alert` ni `navigation`.
3. **Modelo** no sabe que existen pantallas: nada de `react`, `Alert`, `navigation`, `@rneui`.
4. Navegar y mostrar avisos (`Alert`) es trabajo de la Vista. El VistaModelo solo devuelve el resultado.
5. Los permisos viven en un solo lugar: `permisosDe` en `src/model/usuarios.ts`. Nunca preguntar por el rol dentro de una pantalla.
6. **El SQL solo se escribe en `model/repository/datos.ts`.** Todo lo que toca varias tablas va en una transacción.
7. **Primero se guarda, después cambia la pantalla.** El AppViewModel escribe en la base y solo si salió bien actualiza el estado.
8. **Cambiar las tablas = agregar una migración nueva** al final de `MIGRACIONES` en `esquema.ts`. Nunca editar una ya publicada.

## Usuarios

No hay cuentas de fábrica ni modo de prueba. La primera vez que se abre la app se crea la cuenta del dueño
(pantalla `Setup`); el dueño da de alta a los empleados desde Ajustes. Contraseña mínima: 6 caracteres.
El respaldo (`.json`) lleva productos y ventas, nunca usuarios ni contraseñas.

## Convenciones

- Textos de la interfaz en español. Colores solo desde `src/view/theme.ts`.
- Dinero con `peso()` de `src/view/formato.ts`. Los cálculos de cobro se redondean a centavos.
- Cada regla nueva del negocio lleva su prueba en `tests/model/`; cada consulta SQL nueva, en `tests/repository/`.
- Las pruebas del repositorio usan SQLite real en memoria (`node:sqlite`, Node 22 o más nuevo).
