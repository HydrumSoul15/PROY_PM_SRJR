import type { NavigatorScreenParams, CompositeScreenProps } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { DetalleParams } from '../model/tipos';
export type Pestañas = { Inicio: undefined; Cobro: undefined; Consultar: undefined; Inventario: undefined; Ventas: undefined; Ajustes: undefined };
export type Raiz = { Configuracion: undefined; Login: undefined; Tabs: NavigatorScreenParams<Pestañas> | undefined; Detalle: DetalleParams };
export type PantallaTab<T extends keyof Pestañas> = CompositeScreenProps<BottomTabScreenProps<Pestañas, T>, NativeStackScreenProps<Raiz>>;
export type PantallaDetalle = NativeStackScreenProps<Raiz, 'Detalle'>;
