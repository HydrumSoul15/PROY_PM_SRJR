// VIEW · Configuración inicial: se muestra solo la primera vez, para crear la cuenta del dueño
import React, { useEffect, useRef } from 'react';
import { Animated, Image, KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { Button, Icon, Input as ThemedInput, Text } from '@rneui/themed';
import type { Input as InputInstance, InputProps } from '@rneui/base';
import { useSetupViewModel } from '../../viewmodel/useSetupViewModel';
import { colores, sombra } from '../theme';

const Input = ThemedInput as unknown as React.ForwardRefExoticComponent<
  React.PropsWithoutRef<InputProps> & React.RefAttributes<InputInstance>
>;

export default function Setup() {
  const vm = useSetupViewModel();
  const correoRef = useRef<InputInstance | null>(null);
  const passRef = useRef<InputInstance | null>(null);
  const repetirRef = useRef<InputInstance | null>(null);

  const sacudida = useRef(new Animated.Value(0)).current;
  const sacudir = () =>
    Animated.sequence([
      Animated.timing(sacudida, { toValue: 10, duration: 60, useNativeDriver: true }),
      Animated.timing(sacudida, { toValue: -10, duration: 60, useNativeDriver: true }),
      Animated.timing(sacudida, { toValue: 6, duration: 60, useNativeDriver: true }),
      Animated.timing(sacudida, { toValue: 0, duration: 60, useNativeDriver: true }),
    ]).start();

  const crear = async () => {
    if (!(await vm.crear())) sacudir();
  };

  const campoPass = {
  autoCapitalize: 'none' as const,
  autoCorrect: false,
  secureTextEntry: !vm.verPass
};

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colores.crema }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 20 }} keyboardShouldPersistTaps="handled">
        <Image
          source={require('../../../assets/logo.png')}
          style={{ width: 110, height: 110, borderRadius: 55, alignSelf: 'center', marginBottom: 14 }}
        />
        <Text style={{ fontSize: 24, fontWeight: 'bold', color: colores.texto, textAlign: 'center' }}>Bienvenido a Mi Casita</Text>
        <Text style={{ fontSize: 16, color: colores.gris, textAlign: 'center', marginTop: 4, marginBottom: 16 }}>
          Crea la cuenta del dueño. Con ella entras a la app y das de alta a tus empleados.
        </Text>

        <Animated.View
          style={{
            backgroundColor: colores.blanco, borderRadius: 16, paddingTop: 20, paddingHorizontal: 8, paddingBottom: 16,
            ...sombra, transform: [{ translateX: sacudida }],
          }}
        >
          <Input
            label="Tu nombre"
            labelStyle={{ color: colores.texto, fontSize: 16 }}
            value={vm.datos.nombre}
            onChangeText={vm.cambiar('nombre')}
            autoCapitalize="words"
            returnKeyType="next"
            onSubmitEditing={() => correoRef.current?.focus()}
            leftIcon={{ name: 'account-outline', type: 'mci', color: colores.verde }}
          />
          <Input
            ref={correoRef}
            label="Correo"
            labelStyle={{ color: colores.texto, fontSize: 16 }}
            value={vm.datos.email}
            onChangeText={vm.cambiar('email')}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            returnKeyType="next"
            onSubmitEditing={() => passRef.current?.focus()}
            leftIcon={{ name: 'email-outline', type: 'mci', color: colores.verde }}
          />
          <Input
            ref={passRef}
            label={`Contraseña (mínimo ${vm.minPassword} caracteres)`}
            labelStyle={{ color: colores.texto, fontSize: 16 }}
            value={vm.datos.pass}
            onChangeText={vm.cambiar('pass')}
            {...campoPass}
            returnKeyType="next"
            onSubmitEditing={() => repetirRef.current?.focus()}
            leftIcon={{ name: 'lock-outline', type: 'mci', color: colores.verde }}
            rightIcon={{ name: vm.verPass ? 'eye-off-outline' : 'eye-outline', type: 'mci', color: colores.gris, onPress: vm.alternarVerPass }}
          />
          <Input
            ref={repetirRef}
            label="Repite la contraseña"
            labelStyle={{ color: colores.texto, fontSize: 16 }}
            value={vm.datos.repetir}
            onChangeText={vm.cambiar('repetir')}
            {...campoPass}
            returnKeyType="done"
            onSubmitEditing={crear}
            leftIcon={{ name: 'lock-check-outline', type: 'mci', color: colores.verde }}
          />

          {vm.error !== '' && (
            <View style={{ flexDirection: 'row', alignItems: 'center', marginHorizontal: 10, marginBottom: 12 }}>
              <Icon name="alert-circle-outline" type="mci" color={colores.rojo} size={22} />
              <Text style={{ color: colores.rojo, fontSize: 15, marginLeft: 6, flex: 1 }}>{vm.error}</Text>
            </View>
          )}

          <Button
            title="Crear cuenta y entrar"
            loading={vm.guardando}
            onPress={crear}
            containerStyle={{ marginHorizontal: 10 }}
            buttonStyle={{ backgroundColor: colores.verde, paddingVertical: 14, borderRadius: 12 }}
            titleStyle={{ fontWeight: 'bold' }}
          />
        </Animated.View>

        <Text style={{ color: colores.gris, fontSize: 14, textAlign: 'center', marginTop: 16 }}>
          Anota tu contraseña en un lugar seguro: si la olvidas, no hay forma de recuperarla.
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
