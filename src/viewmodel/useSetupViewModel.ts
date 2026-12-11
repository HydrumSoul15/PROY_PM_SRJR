// VIEWMODEL · Configuración inicial
// La primera vez que se abre la app no hay ningún usuario: aquí se crea la cuenta del dueño.
import { useState } from 'react';
import { MIN_PASSWORD } from '../model/usuarios';
import { useAppViewModel } from './AppViewModel';

export function useSetupViewModel() {
  const { crearDueno } = useAppViewModel();
  const [datos, setDatos] = useState({ nombre: '', email: '', pass: '', repetir: '' });
  const [verPass, setVerPass] = useState(false);
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);

  const cambiar = (k: "nombre" | "email" | "pass" | "repetir") => (v: string) => { setDatos((d) => ({ ...d, [k]: v })); setError(''); };

  // Devuelve true si se creó la cuenta (y la app entra sola); la vista usa el false para sacudir la tarjeta
  const crear = async () => {
    if (guardando) return false;
    if (datos.pass !== datos.repetir) {
      setError('Las contraseñas no coinciden.');
      return false;
    }
    setGuardando(true);
    const falla = await crearDueno(datos);
    setGuardando(false);
    if (falla) {
      setError(falla);
      return false;
    }
    return true;
  };

  return { minPassword: MIN_PASSWORD, datos, cambiar, verPass, alternarVerPass: () => setVerPass((v) => !v), error, guardando, crear };
}
