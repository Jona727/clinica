import { useEffect, useRef, useState } from 'react';
import { Bot, Send, User, RotateCcw } from 'lucide-react';
import { useAsistente } from '../hooks/useAsistente';
import toast from 'react-hot-toast';

type MensajeVisible = { role: 'user' | 'assistant'; texto: string };

const extraerMensajesVisibles = (historial: any[]): MensajeVisible[] => {
  const visibles: MensajeVisible[] = [];
  for (const msg of historial) {
    if (msg.role === 'user' && typeof msg.content === 'string') {
      visibles.push({ role: 'user', texto: msg.content });
    } else if (msg.role === 'assistant' && Array.isArray(msg.content)) {
      const texto = msg.content
        .filter((b: any) => b.type === 'text')
        .map((b: any) => b.text)
        .join('\n');
      if (texto) visibles.push({ role: 'assistant', texto });
    }
  }
  return visibles;
};

const SUGERENCIAS = [
  '¿Qué turnos tengo mañana?',
  'Agendame un turno con Juan Pérez el jueves a las 15',
  '¿Cuándo está disponible la Dra. para la próxima semana?',
];

export const Asistente = () => {
  const { historial, enviarMensaje, isLoading, reiniciar } = useAsistente();
  const [texto, setTexto] = useState('');
  const contenedorRef = useRef<HTMLDivElement>(null);

  const mensajes = extraerMensajesVisibles(historial);

  useEffect(() => {
    contenedorRef.current?.scrollTo({ top: contenedorRef.current.scrollHeight, behavior: 'smooth' });
  }, [mensajes.length, isLoading]);

  const handleEnviar = async (textoAEnviar?: string) => {
    const mensaje = (textoAEnviar ?? texto).trim();
    if (!mensaje || isLoading) return;
    setTexto('');
    try {
      await enviarMensaje(mensaje);
    } catch (err: any) {
      if (err.response?.status === 503) {
        toast.error('El asistente todavía no está configurado (falta la clave de Anthropic en el servidor).');
      } else {
        toast.error(err.response?.data?.message || 'No pude procesar el mensaje, probá de nuevo.');
      }
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleEnviar();
    }
  };

  return (
    <div className="h-full flex flex-col space-y-6 animate-in fade-in duration-500">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 shrink-0">
        <div>
          <p className="eyebrow">Beta</p>
          <h2 className="font-serif text-3xl text-warm-900 mt-1">Asistente de Agenda</h2>
        </div>
        {mensajes.length > 0 && (
          <button onClick={reiniciar} className="btn-ghost text-sm py-2">
            <RotateCcw className="w-4 h-4" /> Nueva conversación
          </button>
        )}
      </div>

      <div className="surface flex-1 min-h-0 flex flex-col overflow-hidden">
        <div ref={contenedorRef} className="flex-1 overflow-y-auto p-6 space-y-4">
          {mensajes.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-4">
              <div className="w-12 h-12 rounded-full bg-brand-50 text-brand-600 flex items-center justify-center mb-4">
                <Bot className="w-6 h-6" />
              </div>
              <p className="text-warm-700 font-semibold mb-1">Contame qué necesitás con la agenda</p>
              <p className="text-sm text-warm-400 mb-6 max-w-sm">
                Puedo buscar pacientes, ver disponibilidad, y crear, reprogramar o cancelar turnos. Para eliminar algo o tocar pagos/historias clínicas, seguís usando las pantallas normales.
              </p>
              <div className="flex flex-col gap-2 w-full max-w-sm">
                {SUGERENCIAS.map(s => (
                  <button
                    key={s}
                    onClick={() => handleEnviar(s)}
                    className="text-sm text-left px-4 py-2.5 rounded-xl border border-warm-200 text-warm-600 hover:border-brand-300 hover:bg-brand-50/50 transition-colors"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            mensajes.map((m, i) => (
              <div key={i} className={`flex items-start gap-3 ${m.role === 'user' ? 'flex-row-reverse' : ''}`}>
                <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${m.role === 'user' ? 'bg-warm-200 text-warm-700' : 'bg-brand-50 text-brand-600'}`}>
                  {m.role === 'user' ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
                </div>
                <div className={`max-w-[75%] px-4 py-2.5 rounded-2xl text-sm whitespace-pre-wrap leading-relaxed ${
                  m.role === 'user' ? 'bg-warm-900 text-warm-50 rounded-tr-sm' : 'bg-warm-50 border border-warm-100 text-warm-800 rounded-tl-sm'
                }`}>
                  {m.texto}
                </div>
              </div>
            ))
          )}
          {isLoading && (
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-full bg-brand-50 text-brand-600 flex items-center justify-center shrink-0">
                <Bot className="w-4 h-4" />
              </div>
              <div className="px-4 py-3 rounded-2xl rounded-tl-sm bg-warm-50 border border-warm-100 flex gap-1 items-center">
                <span className="w-1.5 h-1.5 rounded-full bg-warm-400 animate-bounce [animation-delay:-0.3s]" />
                <span className="w-1.5 h-1.5 rounded-full bg-warm-400 animate-bounce [animation-delay:-0.15s]" />
                <span className="w-1.5 h-1.5 rounded-full bg-warm-400 animate-bounce" />
              </div>
            </div>
          )}
        </div>

        <div className="p-4 border-t border-warm-100 bg-warm-50/50 shrink-0 flex items-end gap-3">
          <textarea
            rows={1}
            className="field-input resize-none flex-1 bg-white max-h-32"
            placeholder="Escribí tu pedido..."
            value={texto}
            onChange={e => setTexto(e.target.value)}
            onKeyDown={handleKeyDown}
          />
          <button onClick={() => handleEnviar()} disabled={isLoading || !texto.trim()} className="btn-primary py-2.5 px-4 shrink-0">
            <Send className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
