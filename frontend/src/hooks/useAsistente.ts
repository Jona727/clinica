import { useState } from 'react';
import api from '../services/api';

export const useAsistente = () => {
  const [historial, setHistorial] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const enviarMensaje = async (texto: string) => {
    const nuevoHistorial = [...historial, { role: 'user', content: texto }];
    setHistorial(nuevoHistorial);
    setIsLoading(true);
    try {
      const { data } = await api.post('/asistente/chat', { mensajes: nuevoHistorial });
      setHistorial(data.historial);
      return data.mensaje as string;
    } finally {
      setIsLoading(false);
    }
  };

  const reiniciar = () => setHistorial([]);

  return { historial, enviarMensaje, isLoading, reiniciar };
};
