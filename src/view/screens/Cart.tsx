import type { AvisoCobro } from '../../viewmodel/useCartViewModel';
import type { PantallaTab } from '../navegacion';
// VIEW · Cobro: cámara, cuenta y pago en una sola pantalla. Dibuja y avisa al ViewModel lo que hace el usuario.
import React from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, ScrollView, Vibration, View } from 'react-native';
import { Button, Icon, Input, Text } from '@rneui/themed';
import { useCartViewModel } from '../../viewmodel/useCartViewModel';
import Visor from '../components/Visor';
import { colores, sombra } from '../theme';
import { peso } from '../formato';

const ALTO_VISOR = 140;

// Botón redondo para sumar o quitar piezas
function Paso({ icono, color, onPress, etiqueta }: { icono: string; color: string; onPress: () => void; etiqueta: string }) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      style={({ pressed }) => ({
        width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center',
        backgroundColor: pressed ? '#e0e0e0' : '#f1f1f1',
      })}
    >
      <Icon name={icono} type="mci" size={21} color={color} />
    </Pressable>
  );
}

// Cantidad que se puede escribir a mano (ej. 12 piezas); al salir del campo se aplica
function Cantidad({ valor, onFijar }: { valor: number; onFijar: (valor: string) => void }) {
  const [texto, setTexto] = React.useState(String(valor));
  React.useEffect(() => setTexto(String(valor)), [valor]);
  return (
    <Input
      value={texto}
      onChangeText={(t) => {
        const limpio = t.replace(/[^0-9]/g, '');
        setTexto(limpio);
        if (Number(limpio) >= 1) onFijar(limpio); // se aplica al escribir: no hace falta salir del campo antes de cobrar
      }}
      onEndEditing={() => { if (!(Number(texto) >= 1)) onFijar(texto); }} // vacío o 0: quita el producto de la cuenta
      keyboardType="number-pad"
      selectTextOnFocus
      containerStyle={{ width: 52, paddingHorizontal: 0 }}
      inputContainerStyle={{ borderBottomWidth: 0, minHeight: 36 }}
      inputStyle={{ textAlign: 'center', fontSize: 18, fontWeight: 'bold', color: colores.texto, minHeight: 36 }}
      errorStyle={{ height: 0, margin: 0 }}
      accessibilityLabel="Cantidad de piezas"
    />
  );
}

// Aviso sobre la cámara: lo que acaba de agregarse, o el código que no está registrado
function Aviso({ aviso, onRegistrar, onCerrar }: { aviso: AvisoCobro | null; onRegistrar: () => void; onCerrar: () => void }) {
  if (!aviso) return null;
  const nuevo = aviso.tipo === 'agregado';
  return (
    <View
      style={{
        flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 8,
        backgroundColor: nuevo ? colores.verde : colores.naranja,
      }}
    >
      <Icon name={nuevo ? 'check-circle' : 'alert-circle'} type="mci" size={20} color={colores.blanco} />
      <Text numberOfLines={1} style={{ flex: 1, marginLeft: 8, color: colores.blanco, fontWeight: 'bold', fontSize: 15 }}>
        {nuevo ? `+1  ${aviso.texto}` : `Código ${aviso.codigo} no registrado`}
      </Text>
      {!nuevo && (
        <>
          <Pressable onPress={onRegistrar} hitSlop={8} style={{ paddingHorizontal: 10 }}>
            <Text style={{ color: colores.blanco, fontWeight: 'bold', textDecorationLine: 'underline' }}>Registrar</Text>
          </Pressable>
          <Pressable onPress={onCerrar} hitSlop={8} accessibilityLabel="Cerrar aviso">
            <Icon name="close" type="mci" size={20} color={colores.blanco} />
          </Pressable>
        </>
      )}
    </View>
  );
}

export default function Cart({ navigation }: PantallaTab<'Cobro'>) {
  const vm = useCartViewModel();
  const [errorLibre, setErrorLibre] = React.useState('');

  const alLeer = (codigo: string) => {
    const r = vm.escanear(codigo);
    if (r.tipo === 'agregado') Vibration.vibrate(50);
    else if (r.tipo === 'noRegistrado') Vibration.vibrate([0, 70, 70, 70]);
    return r.tipo === 'agregado';
  };

  const buscando = vm.busqueda.trim().length >= 2;
  const hayCuenta = vm.cuenta.length > 0;

  return (
    <View style={{ flex: 1, backgroundColor: colores.crema }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <Visor alto={ALTO_VISOR} onLectura={alLeer} />
        <Aviso
          aviso={vm.aviso}
          onCerrar={vm.cerrarAviso}
          onRegistrar={() => {
            const codigo = vm.aviso.codigo;
            vm.cerrarAviso();
            navigation.navigate('Detalle', { codigo, nuevo: true });
          }}
        />

        {/* Buscar por nombre o escribir el código; "Otro" es para artículos sin código de barras */}
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingTop: 8, gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Input
              placeholder="Buscar por nombre o escribir código"
              value={vm.busqueda}
              onChangeText={vm.setBusqueda}
              returnKeyType="search"
              onSubmitEditing={vm.enviarBusqueda}
              containerStyle={{ paddingHorizontal: 0, height: 48 }}
              inputContainerStyle={{ backgroundColor: colores.blanco, borderRadius: 10, borderBottomWidth: 0, paddingHorizontal: 8, minHeight: 44 }}
              leftIcon={{ name: 'magnify', type: 'mci', color: colores.verde, size: 22 }}
              errorStyle={{ height: 0, margin: 0 }}
            />
          </View>
          <Button
            title="Otro"
            icon={{ name: 'plus', type: 'mci', color: colores.verde, size: 18 }}
            type="outline"
            onPress={() => { setErrorLibre(''); vm.abrirLibre(); }}
            containerStyle={{ marginBottom: 4 }}
            buttonStyle={{ borderColor: colores.verde, borderWidth: 1.5, borderRadius: 10, paddingVertical: 9 }}
            titleStyle={{ color: colores.verde, fontWeight: 'bold', fontSize: 15 }}
            accessibilityLabel="Agregar artículo sin código de barras"
          />
        </View>

        {vm.libre && (
          <View style={{ marginHorizontal: 12, marginBottom: 8, padding: 12, backgroundColor: colores.blanco, borderRadius: 12, ...sombra }}>
            <Text style={{ fontWeight: 'bold', color: colores.texto, marginBottom: 6 }}>Artículo sin código de barras</Text>
            <Input
              placeholder="¿Qué es? (pan, tortillas...)"
              value={vm.libre.concepto}
              onChangeText={vm.cambiarLibre('concepto')}
              containerStyle={{ paddingHorizontal: 0 }}
              errorStyle={{ height: 0, margin: 0 }}
            />
            <Input
              placeholder="Precio"
              value={vm.libre.monto}
              onChangeText={(t) => { setErrorLibre(''); vm.cambiarLibre('monto')(t); }}
              keyboardType="decimal-pad"
              leftIcon={{ name: 'currency-usd', type: 'mci', color: colores.verde }}
              containerStyle={{ paddingHorizontal: 0 }}
              errorMessage={errorLibre}
            />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Button title="Cancelar" type="outline" onPress={vm.cerrarLibre} containerStyle={{ flex: 1 }} buttonStyle={{ borderColor: colores.gris, borderRadius: 10 }} titleStyle={{ color: colores.gris }} />
              <Button
                title="Agregar"
                onPress={() => setErrorLibre(vm.agregarLibre() ?? '')}
                containerStyle={{ flex: 1 }}
                buttonStyle={{ backgroundColor: colores.verde, borderRadius: 10 }}
                titleStyle={{ fontWeight: 'bold' }}
              />
            </View>
          </View>
        )}

        {buscando ? (
          <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 12 }}>
            {vm.resultados.length === 0 && (
              <Text style={{ textAlign: 'center', color: colores.gris, marginTop: 16 }}>No hay productos con ese nombre.</Text>
            )}
            {vm.resultados.map((p) => (
              <Pressable
                key={p.codigo}
                onPress={() => vm.agregarProducto(p)}
                style={({ pressed }) => ({
                  backgroundColor: pressed ? '#e8f5e9' : colores.blanco, borderRadius: 12, padding: 12, marginBottom: 8,
                  flexDirection: 'row', alignItems: 'center', ...sombra,
                })}
              >
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={1} style={{ fontSize: 16, fontWeight: 'bold', color: colores.texto }}>{p.nombre}</Text>
                  <Text style={{ fontSize: 13, color: colores.gris }}>{p.stock} en existencias</Text>
                </View>
                <Text style={{ fontSize: 16, fontWeight: 'bold', color: colores.verdeOscuro, marginRight: 8 }}>{peso(p.venta)}</Text>
                <Icon name="plus-circle" type="mci" size={26} color={colores.verde} />
              </Pressable>
            ))}
          </ScrollView>
        ) : (
          <FlatList
            data={vm.cuenta}
            keyExtractor={(i) => i.codigo}
            keyboardShouldPersistTaps="handled"
            style={{ flex: 1 }}
            contentContainerStyle={{ padding: 12, flexGrow: 1 }}
            ListEmptyComponent={
              vm.confirmacion ? (
                <View style={{ backgroundColor: colores.blanco, borderRadius: 16, padding: 16, alignItems: 'center', ...sombra }}>
                  <Icon name="check-circle" type="mci" size={44} color={colores.verde} />
                  <Text style={{ fontSize: 20, fontWeight: 'bold', color: colores.texto, marginTop: 4 }}>Venta registrada</Text>
                  <Text style={{ fontSize: 15, color: colores.gris }}>
                    {peso(vm.confirmacion.total)} · {vm.confirmacion.metodo === 'efectivo' ? 'efectivo' : 'tarjeta'}
                    {vm.confirmacion.segundos ? ` · ${vm.confirmacion.segundos} s` : ''}
                  </Text>
                  {vm.confirmacion.metodo === 'efectivo' && (
                    <>
                      <Text style={{ fontSize: 15, color: colores.gris, marginTop: 10 }}>Cambio a devolver</Text>
                      <Text style={{ fontSize: 40, fontWeight: 'bold', color: colores.verdeOscuro }}>{peso(vm.confirmacion.cambio)}</Text>
                    </>
                  )}
                  <Text style={{ fontSize: 13, color: colores.gris, marginTop: 8 }}>Escanea el siguiente producto para empezar otra venta.</Text>
                  <Button
                    title="Nueva venta"
                    onPress={vm.cerrarConfirmacion}
                    containerStyle={{ alignSelf: 'stretch', marginTop: 10 }}
                    buttonStyle={{ backgroundColor: colores.verde, paddingVertical: 12, borderRadius: 12 }}
                    titleStyle={{ fontWeight: 'bold' }}
                  />
                </View>
              ) : (
                <View style={{ alignItems: 'center', padding: 16 }}>
                  <Icon name="barcode-scan" type="mci" size={48} color={colores.verde} />
                  <Text style={{ fontSize: 17, fontWeight: 'bold', color: colores.texto, marginTop: 8 }}>Escanea el primer producto</Text>
                  <Text style={{ fontSize: 14, color: colores.gris, textAlign: 'center', marginTop: 4 }}>
                    Cada código se agrega solo a la cuenta. Si no tiene código, usa "Otro" o búscalo por nombre.
                  </Text>
                </View>
              )
            }
            renderItem={({ item }) => (
              <View
                style={{
                  backgroundColor: colores.blanco, borderRadius: 12, paddingVertical: 8, paddingHorizontal: 10, marginBottom: 8,
                  flexDirection: 'row', alignItems: 'center', ...sombra,
                }}
              >
                <View style={{ flex: 1, paddingRight: 6 }}>
                  <Text numberOfLines={1} style={{ fontSize: 16, fontWeight: 'bold', color: colores.texto }}>{item.nombre}</Text>
                  <Text style={{ fontSize: 13, color: colores.gris }}>
                    {peso(item.venta)} c/u · <Text style={{ fontWeight: 'bold', color: colores.verdeOscuro }}>{peso(item.venta * item.cant)}</Text>
                  </Text>
                  {item.excede && (
                    <Text style={{ fontSize: 12, fontWeight: 'bold', color: colores.naranja }}>
                      {item.disponible > 0 ? `Solo hay ${item.disponible} en existencias` : 'Sin existencias registradas'}
                    </Text>
                  )}
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Paso
                    icono={item.cant === 1 ? 'delete-outline' : 'minus'}
                    color={item.cant === 1 ? colores.rojo : colores.texto}
                    etiqueta={item.cant === 1 ? 'Quitar de la cuenta' : 'Quitar una pieza'}
                    onPress={() => vm.cambiarCantidad(item.codigo, -1)}
                  />
                  <Cantidad valor={item.cant} onFijar={(n) => vm.fijarCantidad(item.codigo, n)} />
                  <Paso icono="plus" color={colores.verde} etiqueta="Agregar una pieza" onPress={() => vm.cambiarCantidad(item.codigo, 1)} />
                </View>
              </View>
            )}
          />
        )}

        {hayCuenta && (
          <View style={{ backgroundColor: colores.blanco, borderTopLeftRadius: 18, borderTopRightRadius: 18, padding: 12, paddingBottom: 10, ...sombra }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <Text style={{ fontSize: 15, color: colores.gris }}>Total a cobrar</Text>
              <Text style={{ fontSize: 30, fontWeight: 'bold', color: colores.verdeOscuro }}>{peso(vm.importe)}</Text>
            </View>

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
              {vm.opciones.map((o) => {
                const activo = parseFloat(vm.recibido) === o.valor;
                return (
                  <Pressable
                    key={o.etiqueta}
                    onPress={() => vm.setRecibido(String(o.valor))}
                    style={{
                      paddingVertical: 8, paddingHorizontal: 14, borderRadius: 20, borderWidth: 1.5,
                      borderColor: colores.verde, backgroundColor: activo ? colores.verde : colores.blanco,
                    }}
                  >
                    <Text style={{ fontSize: 15, fontWeight: 'bold', color: activo ? colores.blanco : colores.verde }}>{o.etiqueta}</Text>
                  </Pressable>
                );
              })}
              <Pressable
                onPress={vm.alternarOtroMonto}
                style={{ paddingVertical: 8, paddingHorizontal: 14, borderRadius: 20, borderWidth: 1.5, borderColor: colores.gris }}
              >
                <Text style={{ fontSize: 15, fontWeight: 'bold', color: colores.gris }}>Otro monto</Text>
              </Pressable>
            </View>

            {vm.otroMonto && (
              <Input
                placeholder="Efectivo recibido"
                value={vm.recibido}
                onChangeText={vm.setRecibido}
                keyboardType="decimal-pad"
                autoFocus
                containerStyle={{ paddingHorizontal: 0, marginTop: 6 }}
                errorStyle={{ height: 0, margin: 0 }}
                leftIcon={{ name: 'cash', type: 'mci', color: colores.verde }}
              />
            )}

            {vm.recibido !== '' && (
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 6 }}>
                <Text style={{ fontSize: 15, color: colores.gris }}>{vm.cambio >= 0 ? 'Cambio a devolver' : 'Faltan'}</Text>
                <Text style={{ fontSize: 22, fontWeight: 'bold', color: vm.cambio >= 0 ? colores.verde : colores.naranja }}>
                  {peso(Math.abs(vm.cambio))}
                </Text>
              </View>
            )}

            {vm.hayExceso && (
              <Text style={{ fontSize: 13, color: colores.naranja, marginTop: 4 }}>
                Hay productos que superan las existencias. Puedes cobrar, pero revisa tu inventario.
              </Text>
            )}
            {!!vm.error && <Text style={{ fontSize: 14, color: colores.rojo, marginTop: 4 }}>{vm.error}</Text>}

            <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
              <Button
                title="Cobrar efectivo"
                disabled={!vm.alcanza}
                onPress={() => vm.cobrar('efectivo')}
                containerStyle={{ flex: 3 }}
                buttonStyle={{ backgroundColor: colores.verde, paddingVertical: 13, borderRadius: 12 }}
                disabledStyle={{ backgroundColor: '#c8e6c9', borderRadius: 12, paddingVertical: 13 }}
                disabledTitleStyle={{ color: colores.blanco }}
                titleStyle={{ fontWeight: 'bold' }}
              />
              <Button
                title="Tarjeta"
                type="outline"
                onPress={() => vm.cobrar('tarjeta')}
                containerStyle={{ flex: 2 }}
                buttonStyle={{ borderColor: colores.verde, borderWidth: 1.5, paddingVertical: 11, borderRadius: 12 }}
                titleStyle={{ color: colores.verde, fontWeight: 'bold' }}
                accessibilityLabel="Registrar pago con tarjeta"
              />
            </View>
          </View>
        )}
      </KeyboardAvoidingView>
    </View>
  );
}
