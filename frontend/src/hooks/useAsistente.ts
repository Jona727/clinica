import { useState } from 'react';
import api from '../services/api';

export const useAsistente = () => {
  const [historial, setHistorial] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const enviarMensaje = async (texto: string) => {
    const historialPrevio = historial;
    const nuevoHistorial = [...historial, { role: 'user', content: texto }];
    setHistorial(nuevoHistorial);
    setIsLoading(true);
    try {
      const { data } = await api.post('/asistente/chat', { mensajes: nuevoHistorial }, { timeout: 60000 });
      setHistorial(data.historial);
      return data.mensaje as string;
    } catch (error) {
      // Si falló, no dejamos el mensaje del usuario colgado sin respuesta:
      // volvemos al historial previo para que pueda reintentar sin duplicados.
      setHistorial(historialPrevio);
      throw error;
    } finally {
      setIsLoading(false);
    }
  };

  const reiniciar = () => setHistorial([]);

  return { historial, enviarMensaje, isLoading, reiniciar };
};
