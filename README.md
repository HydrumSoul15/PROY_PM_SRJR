# MiCasita
Punto de venta e inventario local desarrollado con Expo y React Native, con arquitectura MVVM y SQLite.

## Requisitos y ejecución
Node.js 22.13 o posterior compatible con el proyecto, npm y un dispositivo compatible con el SDK de Expo indicado en package.json.

```bash
npm ci
npx expo start -c
npm test -- --runInBand
```

Las pruebas de repositorio utilizan `node:sqlite`. Si el ejecutor Jest no inicia por dependencias nativas, `npm run test:node` ejecuta los mismos casos mediante el ejecutor de Node y los mocks de integración; no sustituye la prueba en dispositivo. Para Android, con EAS CLI configurado y una cuenta autorizada:

```bash
npx eas-cli build --platform android --profile preview
```

## Datos
El archivo local `micasita.db` conserva productos, usuarios, ventas y detalle de ventas. La versión 2 del esquema retira la tabla de control del almacenamiento anterior sin borrar las tablas de negocio. Las instalaciones nuevas crean primero la cuenta del dueño. No hay cuentas predeterminadas. El respaldo JSON exporta productos y ventas, no credenciales ni archivos de fotografías. No hay sincronización entre dispositivos.

**Antes de actualizar desde una versión que todavía guardaba datos exclusivamente en AsyncStorage**, utiliza la versión intermedia con migración y confirma que los datos estén en SQLite; exporta un respaldo. Esta versión ya no lee el almacenamiento anterior. No desinstales una instalación con datos que quieras conservar.

## Versión TypeScript

Instala las dependencias con `npm install` (actualiza el lockfile con los tipos nuevos). Inicia con `npx expo start -c`. Para revisar tipos ejecuta `npm run typecheck`. Las pantallas y componentes JSX usan `.tsx`; la lógica usa `.ts`.
