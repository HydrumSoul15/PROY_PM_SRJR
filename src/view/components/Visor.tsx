import type { StyleProp, ViewStyle } from 'react-native';
import type { BarcodeScanningResult } from 'expo-camera';
// VIEW · Visor de cámara compacto para leer códigos de barras sin salir de la pantalla de Cobro
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Linking, Pressable, View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Button, Icon, Text } from '@rneui/themed';
import { colores } from '../theme';

const llenar: ViewStyle = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 };
const Esquina = ({ estilo }: { estilo: StyleProp<ViewStyle> }) => (
  <View style={[{ position: 'absolute', width: 22, height: 22, borderColor: colores.blanco }, estilo]} />
);

// onLectura(codigo) debe devolver true si la lectura se aceptó (así el visor hace su destello verde)
export default function Visor({ alto, onLectura }: { alto: number; onLectura: (codigo: string) => boolean }) {
  const [perm, pedir] = useCameraPermissions();
  const enfocada = useIsFocused();
  const [linterna, setLinterna] = useState(false);
  const destello = useRef(new Animated.Value(0)).current;

  useEffect(() => { if (!enfocada) setLinterna(false); }, [enfocada]);

  const alEscanear = ({ data }: BarcodeScanningResult) => {
    if (!onLectura(data)) return;
    Animated.sequence([
      Animated.timing(destello, { toValue: 0.5, duration: 90, useNativeDriver: true }),
      Animated.timing(destello, { toValue: 0, duration: 220, useNativeDriver: true }),
    ]).start();
  };

  if (perm && !perm.granted) {
    const puedePedir = perm.canAskAgain !== false;
    return (
      <View style={{ height: alto, backgroundColor: colores.blanco, padding: 12, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ fontSize: 15, color: colores.texto, textAlign: 'center', marginBottom: 10 }}>
          {puedePedir ? 'Mi Casita necesita la cámara para leer los códigos.' : 'El permiso de la cámara está desactivado. Actívalo en los ajustes del teléfono.'}
        </Text>
        <Button
          title={puedePedir ? 'Permitir cámara' : 'Abrir ajustes'}
          onPress={puedePedir ? pedir : () => Linking.openSettings()}
          buttonStyle={{ backgroundColor: colores.verde, paddingHorizontal: 20, borderRadius: 10 }}
        />
      </View>
    );
  }

  return (
    <View style={{ height: alto, backgroundColor: '#111', overflow: 'hidden' }}>
      {perm?.granted && enfocada && (
        <>
          <CameraView
            style={llenar}
            enableTorch={linterna}
            onBarcodeScanned={alEscanear}
            barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e', 'code128'] }}
          />
          <View pointerEvents="none" style={{ ...llenar, alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ width: '70%', height: alto - 40 }}>
              <Esquina estilo={{ top: 0, left: 0, borderTopWidth: 3, borderLeftWidth: 3, borderTopLeftRadius: 8 }} />
              <Esquina estilo={{ top: 0, right: 0, borderTopWidth: 3, borderRightWidth: 3, borderTopRightRadius: 8 }} />
              <Esquina estilo={{ bottom: 0, left: 0, borderBottomWidth: 3, borderLeftWidth: 3, borderBottomLeftRadius: 8 }} />
              <Esquina estilo={{ bottom: 0, right: 0, borderBottomWidth: 3, borderRightWidth: 3, borderBottomRightRadius: 8 }} />
              <Animated.View style={{ ...llenar, borderRadius: 8, backgroundColor: colores.verde, opacity: destello }} />
            </View>
          </View>
          <Pressable
            onPress={() => setLinterna((l) => !l)}
            accessibilityRole="button"
            accessibilityLabel={linterna ? 'Apagar linterna' : 'Encender linterna'}
            style={{
              position: 'absolute', top: 8, right: 8, width: 40, height: 40, borderRadius: 20,
              backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center',
            }}
          >
            <Icon name={linterna ? 'flashlight' : 'flashlight-off'} type="mci" size={22} color={colores.blanco} />
          </Pressable>
        </>
      )}
    </View>
  );
}
