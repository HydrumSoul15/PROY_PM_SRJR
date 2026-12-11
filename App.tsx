import type { Raiz, Pestañas } from './src/view/navegacion';
import React from 'react';
import { Image, View } from 'react-native';
import { DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Button, Text, ThemeProvider, createTheme, Icon, registerCustomIconType } from '@rneui/themed';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppViewModelProvider, useAppViewModel } from './src/viewmodel/AppViewModel';
import { colores } from './src/view/theme';

import Login from './src/view/screens/Login';
import Setup from './src/view/screens/Setup';
import Home from './src/view/screens/Home';
import Scan from './src/view/screens/Scan';
import Cart from './src/view/screens/Cart';
import Inventory from './src/view/screens/Inventory';
import Sales from './src/view/screens/Sales';
import Detail from './src/view/screens/Detail';
import Settings from './src/view/screens/Settings';

registerCustomIconType('mci', MaterialCommunityIcons);

// Tema de los componentes (botones y textos) y de la navegación (fondo crema entre pantallas)
const theme = createTheme({
  lightColors: { primary: colores.verde },
  components: { Button: { radius: 10, size: 'lg' }, Text: { style: { fontSize: 18 } } },
});
const temaNavegacion = {
  ...DefaultTheme,
  colors: { ...DefaultTheme.colors, background: colores.crema, primary: colores.verde },
};
const encabezado = {
  headerStyle: { backgroundColor: colores.verde },
  headerTintColor: '#fff',
  headerTitleStyle: { fontWeight: 'bold' as const },
};

const Stack = createNativeStackNavigator<Raiz>();
const Tab = createBottomTabNavigator<Pestañas>();

const tab = (name: keyof Pestañas, component: React.ComponentType<any>, icon: string) => (
  <Tab.Screen
    name={name}
    component={component}
    options={{ tabBarIcon: ({ color, size }) => <Icon name={icon} type="mci" color={color} size={size} /> }}
  />
);

function Tabs() {
  const { permisos } = useAppViewModel();
  return (
    <Tab.Navigator id="Pestanas" screenOptions={{ tabBarActiveTintColor: colores.verde, ...encabezado }}>
      {tab('Inicio', Home, 'home')}
      {tab('Cobro', Cart, 'cart')}
      {tab('Consultar', Scan, 'barcode-scan')}
      {tab('Inventario', Inventory, 'package-variant')}
      {permisos.verVentas && tab('Ventas', Sales, 'chart-bar')}
      {permisos.gestionarUsuarios && tab('Ajustes', Settings, 'cog-outline')}
    </Tab.Navigator>
  );
}

function Root() {
  const { user, necesitaConfiguracion } = useAppViewModel();
  return (
    <Stack.Navigator id="Principal">
      {!user ? (
        necesitaConfiguracion ? (
          <Stack.Screen name="Configuracion" component={Setup} options={{ headerShown: false }} />
        ) : (
          <Stack.Screen name="Login" component={Login} options={{ headerShown: false }} />
        )
      ) : (
        <>
          <Stack.Screen name="Tabs" component={Tabs} options={{ headerShown: false }} />
          <Stack.Screen name="Detalle" component={Detail} options={{ title: 'Producto', ...encabezado }} />
        </>
      )}
    </Stack.Navigator>
  );
}

// Pantalla de bienvenida con el logo: se ve solo el tiempo que tarda en abrir la base de datos (sin espera fija)
function Splash() {
  return (
    <View style={{ flex: 1, backgroundColor: colores.crema, alignItems: 'center', justifyContent: 'center' }}>
      <Image source={require('./assets/logo.png')} style={{ width: 240, height: 240 }} resizeMode="contain" />
    </View>
  );
}

// Si la base de datos no abre, se avisa y se puede reintentar (nunca se muestran datos de ejemplo en su lugar)
function ErrorBase({ onReintentar }: { onReintentar: () => Promise<void> }) {
  return (
    <View style={{ flex: 1, backgroundColor: colores.crema, alignItems: 'center', justifyContent: 'center', padding: 28 }}>
      <Icon name="database-alert-outline" type="mci" size={64} color={colores.naranja} />
      <Text style={{ fontSize: 22, fontWeight: 'bold', color: colores.texto, marginTop: 12, textAlign: 'center' }}>
        No se pudieron abrir tus datos
      </Text>
      <Text style={{ fontSize: 16, color: colores.gris, textAlign: 'center', marginVertical: 10 }}>
        No se borró nada. Cierra la app por completo y ábrela otra vez; si sigue igual, avisa a soporte antes de reinstalarla.
      </Text>
      <Button title="Reintentar" onPress={onReintentar} buttonStyle={{ backgroundColor: colores.verde, paddingHorizontal: 32, borderRadius: 12 }} />
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider theme={theme}>
        <AppViewModelProvider fallback={<Splash />} renderError={(reintentar) => <ErrorBase onReintentar={reintentar} />}>
          <NavigationContainer theme={temaNavegacion}>
            <Root />
          </NavigationContainer>
        </AppViewModelProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
