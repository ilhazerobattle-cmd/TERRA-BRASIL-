import { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Send, X } from 'lucide-react';
// PeerJS (MIT) embutido: online nao depende de baixar biblioteca
import '../vendor/peerjs.min.js';

/* Online por sala com codigo (P2P/WebRTC via PeerJS).
   Sem servidor proprio do Terra Brasil: a sinalizacao usa o servico
   publico do PeerJS so pra conectar os dois aparelhos; posicao, chat
   e voz vao direto de aparelho pra aparelho. Precisa de internet. */

type AnyObj = Record<string, unknown>;
declare global { interface Window { Peer?: new (id?: string) => AnyObj } }

export interface OnlineApi {
  sendChat: (text: string) => void;
  leave: () => void;
}

export function OnlinePanel(props: {
  engine: () => {
    getPlayerPose: () => { x: number; z: number; yaw: number };
    setRemotePlayer: (nick: string, x: number, z: number, yaw: number) => void;
    removeRemotePlayer: () => void;
    onlineChatToast: (nick: string, text: string) => void;
  } | null;
  onStartGame: () => void;
  onClose: () => void;
}) {
  const [nick, setNick] = useState(() => localStorage.getItem('terra-brasil-nick') || 'IIBERTOX');
  const [code, setCode] = useState('');
  const [status, setStatus] = useState('Escolhe: criar sala ou entrar com o código do amigo.');
  const [connected, setConnected] = useState(false);
  const [chatLog, setChatLog] = useState<string[]>([]);
  const [draft, setDraft] = useState('');
  const [muted, setMuted] = useState(false);
  const peerRef = useRef<AnyObj | null>(null);
  const connRef = useRef<AnyObj | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const remotePose = useRef<{ x: number; z: number } | null>(null);

  const loadPeerJs = () => Promise.resolve(Boolean(window.Peer));

  const wireConn = (conn: AnyObj) => {
    connRef.current = conn;
    (conn.on as (ev: string, fn: (d: unknown) => void) => void)('open', () => {
      setConnected(true);
      setStatus('✅ Conectado! Vocês estão na mesma cidade.');
      props.onStartGame();
    });
    (conn.on as (ev: string, fn: (d: unknown) => void) => void)('data', (raw) => {
      const msg = raw as { type: string; nick: string; x?: number; z?: number; yaw?: number; text?: string };
      const engine = props.engine();
      if (!engine) return;
      if (msg.type === 'pos' && msg.x !== undefined && msg.z !== undefined) {
        remotePose.current = { x: msg.x, z: msg.z };
        engine.setRemotePlayer(msg.nick, msg.x, msg.z, msg.yaw ?? 0);
      } else if (msg.type === 'chat' && msg.text) {
        engine.onlineChatToast(msg.nick, msg.text);
        setChatLog((log) => [...log.slice(-6), `${msg.nick}: ${msg.text}`]);
      }
    });
    (conn.on as (ev: string, fn: () => void) => void)('close', () => {
      setConnected(false);
      setStatus('⚠️ Conexão caiu. Você pode voltar pro modo offline sem perder o save.');
      props.engine()?.removeRemotePlayer();
    });
  };

  const startVoice = async (peer: AnyObj, targetId?: string) => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      if (targetId) {
        const call = (peer.call as (id: string, s: MediaStream) => AnyObj)(targetId, stream);
        (call.on as (ev: string, fn: (s: MediaStream) => void) => void)('stream', playRemote);
      }
    } catch {
      setStatus((s) => `${s} (microfone sem permissão: chat de texto funciona)`);
    }
  };
  const playRemote = (stream: MediaStream) => {
    if (!audioRef.current) audioRef.current = new Audio();
    audioRef.current.srcObject = stream;
    void audioRef.current.play().catch(() => undefined);
  };

  const connect = async (host: boolean) => {
    localStorage.setItem('terra-brasil-nick', nick);
    const room = (host ? Math.random().toString(36).slice(2, 8).toUpperCase() : code.trim().toUpperCase());
    if (!room) { setStatus('Digita o código da sala do amigo.'); return; }
    setCode(room);
    setStatus('Conectando… (precisa de internet)');
    if (!(await loadPeerJs()) || !window.Peer) {
      setStatus('⚠️ Conexão online indisponível. O modo OFFLINE continua 100%.');
      return;
    }
    const myId = host ? `terrabrasil-${room}` : undefined;
    const peer = new window.Peer(myId) as AnyObj;
    peerRef.current = peer;
    (peer.on as (ev: string, fn: (a: unknown) => void) => void)('open', (id) => {
      if (host) {
        setStatus(`Sala criada! Código: ${room} — manda pro amigo entrar. Esperando…`);
        void startVoice(peer);
      } else {
        const conn = (peer.connect as (id: string) => AnyObj)(`terrabrasil-${room}`);
        wireConn(conn);
        void startVoice(peer, `terrabrasil-${room}`);
        void id;
      }
    });
    (peer.on as (ev: string, fn: (a: unknown) => void) => void)('connection', (conn) => wireConn(conn as AnyObj));
    (peer.on as (ev: string, fn: (a: unknown) => void) => void)('call', async (callRaw) => {
      const call = callRaw as AnyObj;
      try {
        const stream = streamRef.current ?? await navigator.mediaDevices.getUserMedia({ audio: true });
        streamRef.current = stream;
        (call.answer as (s: MediaStream) => void)(stream);
        (call.on as (ev: string, fn: (s: MediaStream) => void) => void)('stream', playRemote);
      } catch { /* sem mic */ }
    });
    (peer.on as (ev: string, fn: (e: { type?: string }) => void) => void)('error', (err) => {
      setStatus(err.type === 'peer-unavailable'
        ? '⚠️ Sala não encontrada. Confere o código e se o amigo já criou a sala.'
        : '⚠️ Erro de conexão. Confere a internet ou volta pro offline.');
    });
  };

  // Envia posicao + volume da voz por distancia
  useEffect(() => {
    if (!connected) return;
    const t = setInterval(() => {
      const engine = props.engine();
      const conn = connRef.current;
      if (!engine || !conn || !(conn.open as boolean)) return;
      const pose = engine.getPlayerPose();
      (conn.send as (d: unknown) => void)({ type: 'pos', nick, ...pose });
      if (audioRef.current && remotePose.current) {
        const d = Math.hypot(pose.x - remotePose.current.x, pose.z - remotePose.current.z);
        audioRef.current.volume = Math.max(0, Math.min(1, 1 - d / 35));
      }
    }, 180);
    return () => clearInterval(t);
  }, [connected, nick]);

  const leave = () => {
    try { (connRef.current?.close as (() => void) | undefined)?.(); } catch { /* */ }
    try { (peerRef.current?.destroy as (() => void) | undefined)?.(); } catch { /* */ }
    streamRef.current?.getTracks().forEach((t) => t.stop());
    props.engine()?.removeRemotePlayer();
    props.onClose();
  };
  const sendChat = () => {
    const text = draft.trim();
    if (!text || !connRef.current) return;
    (connRef.current.send as (d: unknown) => void)({ type: 'chat', nick, text });
    setChatLog((log) => [...log.slice(-6), `${nick}: ${text}`]);
    setDraft('');
  };
  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    streamRef.current?.getAudioTracks().forEach((t) => { t.enabled = !next; });
  };

  if (connected) {
    return (
      <div className="absolute bottom-24 left-3 z-30 w-64 rounded-2xl bg-stone-900/85 p-2.5 text-white shadow-lg">
        <div className="text-xs font-bold">🌐 Sala {code} · {nick}</div>
        <div className="my-1 max-h-20 overflow-y-auto text-[11px] text-stone-300">
          {chatLog.map((line, i) => <div key={i}>{line}</div>)}
        </div>
        <div className="flex gap-1.5">
          <input value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && sendChat()}
            placeholder="Chat da sala…" className="min-w-0 flex-1 rounded-lg bg-stone-800 px-2 py-1.5 text-xs outline-none" />
          <button type="button" aria-label="Enviar chat" className="rounded-lg bg-emerald-600 px-2.5" onClick={sendChat}><Send className="h-3.5 w-3.5" /></button>
          <button type="button" aria-label="Mutar microfone" className="rounded-lg bg-stone-700 px-2.5" onClick={toggleMute}>
            {muted ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
          </button>
          <button type="button" aria-label="Sair da sala" className="rounded-lg bg-red-700 px-2.5 text-xs font-bold" onClick={leave}>Sair</button>
        </div>
      </div>
    );
  }
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3" role="dialog" aria-label="Modo online">
      <div className="w-full max-w-md rounded-3xl bg-[#10161d] p-5 text-stone-100 shadow-2xl">
        <div className="flex items-center justify-between">
          <h2 className="font-hud text-xl font-bold">🌐 Modo Online</h2>
          <button type="button" aria-label="Fechar online" onClick={leave} className="rounded-lg bg-stone-800 p-2"><X className="h-4 w-4" /></button>
        </div>
        <p className="mt-1 text-xs text-stone-400">
          Sala por código entre dois aparelhos, direto um no outro (precisa de internet).
          Não tem servidor público nem lista de salas. O save offline fica intacto.
        </p>
        <label className="mt-4 block text-xs font-bold text-stone-300">Seu nick</label>
        <input value={nick} onChange={(e) => setNick(e.target.value.slice(0, 14))}
          className="mt-1 w-full rounded-xl bg-stone-800 px-3 py-2.5 font-bold outline-none" />
        <button type="button" onClick={() => void connect(true)}
          className="mt-4 w-full rounded-xl bg-emerald-600 py-3 font-bold text-white">Criar sala (gera código)</button>
        <div className="mt-4 flex gap-2">
          <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase().slice(0, 8))}
            placeholder="CÓDIGO" className="min-w-0 flex-1 rounded-xl bg-stone-800 px-3 py-2.5 text-center font-mono font-bold tracking-widest outline-none" />
          <button type="button" onClick={() => void connect(false)}
            className="rounded-xl bg-sky-600 px-5 py-2.5 font-bold text-white">Entrar</button>
        </div>
        <p className="mt-4 rounded-xl bg-stone-900 px-3 py-2.5 text-sm">{status}</p>
      </div>
    </div>
  );
}
