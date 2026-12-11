// VIEWMODEL · Login
// Guarda lo que se escribe, decide si se puede entrar y expone el mensaje de error.
// Después de varios intentos fallidos seguidos, bloquea el acceso unos segundos.
import { useRef, useState } from 'react';
import { SIN_INTENTOS, despuesDeFallar, segundosDeEspera } from '../model/usuarios';
import { useAppViewModel } from './AppViewModel';

export function useLoginViewModel() {
  const { login } = useAppViewModel();
  const [email, setEmail] = useState('');
  const [pass, setPass] = useState('');
  const [verPass, setVerPass] = useState(false);
  const [error, setError] = useState('');
  const intentos = useRef(SIN_INTENTOS);

  const cambiarEmail = (t: string) => { setEmail(t); setError(''); };
  const cambiarPass = (t: string) => { setPass(t); setError(''); };
  const alternarVerPass = () => setVerPass((v) => !v);

  // Devuelve true si entró; la vista usa el false para sacudir la tarjeta
  const entrar = async () => {
    const espera = segundosDeEspera(intentos.current, Date.now());
    if (espera > 0) {
      setError(`Demasiados intentos. Espera ${espera} s para volver a intentar.`);
      return false;
    }
    if (!email.trim() || !pass) {
      setError('Escribe tu correo y tu contraseña.');
      return false;
    }
    if (!(await login(email, pass))) {
      intentos.current = despuesDeFallar(intentos.current, Date.now());
      const bloqueado = segundosDeEspera(intentos.current, Date.now());
      setError(bloqueado > 0 ? `Demasiados intentos. Espera ${bloqueado} s para volver a intentar.` : 'El correo o la contraseña no coinciden.');
      return false;
    }
    intentos.current = SIN_INTENTOS;
    return true;
  };

  return { email, pass, verPass, error, cambiarEmail, cambiarPass, alternarVerPass, entrar };
}
