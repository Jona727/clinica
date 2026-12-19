import { useEffect, useRef, useState } from 'react';
import { Bot, Send, User, RotateCcw, X, Mic } from 'lucide-react';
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
  '¿Cómo está mi agenda de hoy? ¿Hay huecos libres?',
];

const SpeechRecognitionClass =
  typeof window !== 'undefined' ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition : null;

export const AsistenteWidget = () => {
  const [isOpen, setIsOpen] = useState(false);
  const { historial, enviarMensaje, isLoading, reiniciar } = useAsistente();
  const [texto, setTexto] = useState('');
  const [escuchando, setEscuchando] = useState(false);
  const contenedorRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);

  const mensajes = extraerMensajesVisibles(historial);

  useEffect(() => {
    if (isOpen) contenedorRef.current?.scrollTo({ top: contenedorRef.current.scrollHeight, behavior: 'smooth' });
  }, [mensajes.length, isLoading, isOpen]);

  useEffect(() => {
    if (!isOpen) recognitionRef.current?.stop();
  }, [isOpen]);

  const toggleEscuchar = () => {
    if (!SpeechRecognitionClass) {
      toast.error('Tu navegador no soporta dictado por voz. Probá con Chrome o Edge.');
      return;
    }
    if (escuchando) {
      recognitionRef.current?.stop();
      return;
    }
    const recognition = new SpeechRecognitionClass();
    recognition.lang = 'es-AR';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.onresult = (event: any) => {
      const transcript = event.results[0][0].transcript;
      setTexto(prev => (prev ? `${prev} ${transcript}` : transcript));
    };
    recognition.onerror = (event: any) => {
      if (event.error !== 'no-speech' && event.error !== 'aborted') {
        toast.error('No pude escuchar bien, probá de nuevo.');
      }
    };
    recognition.onend = () => setEscuchando(false);
    recognitionRef.current = recognition;
    recognition.start();
    setEscuchando(true);
  };

  const handleEnviar = async (textoAEnviar?: string) => {
    const mensaje = (textoAEnviar ?? texto).trim();
    if (!mensaje || isLoading) return;
    setTexto('');
    try {
      await enviarMensaje(mensaje);
    } catch (err: any) {
      setTexto(mensaje);
      if (err.response?.status === 503) {
        toast.error('El asistente todavía no está configurado (falta la clave de Anthropic en el servidor).');
      } else if (err.code === 'ECONNABORTED') {
        toast.error('El asistente tardó demasiado en responder. Probá de nuevo.');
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
    <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end">
      {isOpen && (
        <div className="mb-3 w-[min(92vw,380px)] h-[min(70vh,560px)] bg-white rounded-2xl shadow-2xl border border-warm-200 flex flex-col overflow-hidden animate-in fade-in slide-in-from-bottom-4 duration-200">
          <div className="px-4 py-3 border-b border-warm-100 bg-warm-900 text-white flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-7 h-7 rounded-full bg-white/10 flex items-center justify-center shrink-0">
                <Bot className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold leading-none truncate">Asistente de Agenda</p>
                <p className="text-[10px] text-warm-400 uppercase tracking-wider mt-1">Beta</p>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {mensajes.length > 0 && (
                <button onClick={reiniciar} title="Nueva conversación" className="p-1.5 text-warm-400 hover:text-white rounded-lg hover:bg-white/10 transition-colors">
                  <RotateCcw className="w-4 h-4" />
                </button>
              )}
              <button onClick={() => setIsOpen(false)} title="Cerrar" className="p-1.5 text-warm-400 hover:text-white rounded-lg hover:bg-white/10 transition-colors">
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div ref={contenedorRef} className="flex-1 overflow-y-auto p-4 space-y-3 bg-warm-50/30">
            {mensajes.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center px-2">
                <div className="w-10 h-10 rounded-full bg-brand-50 text-brand-600 flex items-center justify-center mb-3">
                  <Bot className="w-5 h-5" />
                </div>
                <p className="text-warm-700 font-semibold text-sm mb-1">Contame qué necesitás con la agenda</p>
                <p className="text-xs text-warm-400 mb-4 max-w-xs">
                  Puedo buscar pacientes, ver disponibilidad, y crear, reprogramar o cancelar turnos.
                </p>
                <div className="flex flex-col gap-2 w-full">
                  {SUGERENCIAS.map(s => (
                    <button
                      key={s}
                      onClick={() => handleEnviar(s)}
                      className="text-xs text-left px-3 py-2 rounded-lg border border-warm-200 text-warm-600 hover:border-brand-300 hover:bg-brand-50/50 transition-colors"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              mensajes.map((m, i) => (
                <div key={i} className={`flex items-start gap-2 ${m.role === 'user' ? 'flex-row-reverse' : ''}`}>
                  <div className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${m.role === 'user' ? 'bg-warm-200 text-warm-700' : 'bg-brand-50 text-brand-600'}`}>
                    {m.role === 'user' ? <User className="w-3.5 h-3.5" /> : <Bot className="w-3.5 h-3.5" />}
                  </div>
                  <div className={`max-w-[78%] px-3 py-2 rounded-2xl text-sm whitespace-pre-wrap leading-relaxed ${
                    m.role === 'user' ? 'bg-warm-900 text-warm-50 rounded-tr-sm' : 'bg-white border border-warm-100 text-warm-800 rounded-tl-sm'
                  }`}>
                    {m.texto}
                  </div>
                </div>
              ))
            )}
            {isLoading && (
              <div className="flex items-start gap-2">
                <div className="w-6 h-6 rounded-full bg-brand-50 text-brand-600 flex items-center justify-center shrink-0">
                  <Bot className="w-3.5 h-3.5" />
                </div>
                <div className="px-3 py-2.5 rounded-2xl rounded-tl-sm bg-white border border-warm-100 flex gap-1 items-center">
                  <span className="w-1.5 h-1.5 rounded-full bg-warm-400 animate-bounce [animation-delay:-0.3s]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-warm-400 animate-bounce [animation-delay:-0.15s]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-warm-400 animate-bounce" />
                </div>
              </div>
            )}
          </div>

          <div className="p-3 border-t border-warm-100 bg-white shrink-0 flex items-end gap-2">
            <textarea
              rows={1}
              className="field-input resize-none flex-1 bg-white max-h-24 text-sm"
              placeholder="Escribí tu pedido..."
              value={texto}
              onChange={e => setTexto(e.target.value)}
              onKeyDown={handleKeyDown}
            />
            {SpeechRecognitionClass && (
              <button
                type="button"
                onClick={toggleEscuchar}
                title={escuchando ? 'Detener dictado' : 'Hablar'}
                className={`p-2.5 rounded-xl border transition-colors shrink-0 ${
                  escuchando ? 'bg-red-50 border-red-200 text-red-600 animate-pulse' : 'border-warm-200 text-warm-500 hover:border-brand-300 hover:text-brand-600'
                }`}
              >
                <Mic className="w-4 h-4" />
              </button>
            )}
            <button onClick={() => handleEnviar()} disabled={isLoading || !texto.trim()} className="btn-primary py-2 px-3 shrink-0">
              <Send className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      <button
        onClick={() => setIsOpen(v => !v)}
        className="w-14 h-14 rounded-full bg-warm-900 text-white shadow-xl flex items-center justify-center hover:bg-warm-800 transition-colors shrink-0"
        title="Asistente de Agenda"
      >
        {isOpen ? <X className="w-6 h-6" /> : <Bot className="w-6 h-6" />}
      </button>
    </div>
  );
};
