import { useEffect, useRef, useState } from 'react';
import { Camera, Landmark, MapPin, MessageCircle, Mic, Phone, Plane, RefreshCcw, Send, Settings, Target, Users, Video, Wifi, X } from 'lucide-react';
import { MISSIONS } from '../game/worldData';
import { MISSOES_HISTORIA, PROTAGONISTA } from '../game/historia';

interface Contact { id: string; name: string; role: string; emoji: string; color: string; lines: string[]; reply: string }
const CONTACTS: Contact[] = [
  { id: 'prefeito', name: 'Prefeito Valter', role: 'Prefeitura de Vila Brasil', emoji: '🏛️', color: '#166534',
    lines: ['Bom dia! Aqui é o prefeito Valter.', 'A cidade tá crescendo: shopping, praça e o Morro organizado.', 'Te passei uma missão da prefeitura, confere aí no GPS!'],
    reply: 'Recebido! Passa na prefeitura que a gente conversa. 🏛️' },
  { id: 'gangue', name: 'Rafa do Morro', role: 'Chefe da gangue', emoji: '🧢', color: '#b91c1c',
    lines: ['Fala aí. No morro quem manda é a gente.', 'Entra de boa, sem arma na mão, que tá tranquilo.', 'Arrumou confusão, a gente reage. Aviso dado.'],
    reply: 'Tá avisado: no morro, respeito em primeiro lugar.' },
  { id: 'armas', name: 'Capitão — Casa das Armas', role: 'Loja de armas', emoji: '🎯', color: '#3f4a2e',
    lines: ['Casa das Armas, Capitão falando.', 'Espingarda R$1.800, rifle R$3.200, colete a partir de R$450.', 'Passa aqui na Vila Brasil, busca "armas" no GPS.'],
    reply: 'Preço fechado, soldado. Te espero na loja.' },
  { id: 'mecanico', name: 'Seu Tonho', role: 'Oficina Mecânica', emoji: '🔧', color: '#334155',
    lines: ['Oficina do Tonho!', 'Bateu o carro? Traz aqui que eu deixo novo por R$150.', 'Amassado, fumaça, pneu furado: a gente resolve.'],
    reply: 'Pode trazer o carro que eu conserto na hora.' },
  { id: 'taxi', name: 'Táxi / Mototáxi', role: 'Corrida na cidade', emoji: '🚕', color: '#b45309',
    lines: ['Ponto de táxi, boa tarde!', 'Já tô mandando um táxi pra sua localização.', 'Ele para do seu lado, é só entrar.'],
    reply: 'Táxi a caminho da sua localização! 🚕' },
  { id: 'samu', name: 'SAMU 192', role: 'Emergência médica', emoji: '🚑', color: '#dc2626',
    lines: ['SAMU, qual a emergência?', 'Fica calmo, a equipe já tá a caminho.', 'Você foi atendido. Se cuida aí!'],
    reply: 'Equipe do SAMU acionada. 🚑' },
  { id: 'bombeiros', name: 'Bombeiros 193', role: 'Quartel 193', emoji: '🚒', color: '#991b1b',
    lines: ['Bombeiros 193, pode falar.', 'Incêndio ou resgate, a gente chega rápido.', 'Anotado! Viatura saindo do quartel.'],
    reply: 'Viatura dos bombeiros acionada. 🚒' },
  { id: 'imobiliaria', name: 'Imobiliária Lar Brasil', role: 'Casas à venda', emoji: '🏠', color: '#0369a1',
    lines: ['Imobiliária Lar Brasil, boa tarde!', 'Temos casas na Vila, na praia e no sertão.', 'Busca a casa no GPS e compra na porta dela.'],
    reply: 'Te mando as opções de casa. 🏠' },
  { id: 'professora', name: 'Professora Marta', role: 'Escola SEJA · Lagoa do Mato', emoji: '🎓', color: '#7c3aed',
    lines: ['Cauã, a aula do SEJA vai começar!', 'Traz o caderno que hoje tem leitura e conta.', 'Nunca é tarde pra estudar, meu filho.'],
    reply: 'Te espero na sala, Cauã! 🎓' },
  { id: 'amigo', name: 'Marquinhos', role: 'Amigo da Vila', emoji: '😎', color: '#16a34a',
    lines: ['E aí, meu parceiro!', 'Bora jogar uma bola na quadra do Morro?', 'Depois a gente passa no shopping.'],
    reply: 'Fechou! Te encontro na quadra. ⚽' },
];

interface Post { id: string; user: string; emoji: string; text: string; photo?: string; likes: number; liked?: boolean; comments: string[] }
interface PhoneData {
  messages: Record<string, { from: 'me' | 'npc'; text: string }[]>;
  posts: Post[]; photos: string[]; followers: number;
  caseId?: string; wallpaperId?: string; airplane?: boolean;
  brightness?: number; battery?: number;
}
const CASES = [
  { id: 'brasil', name: 'Verde Brasil', frame: 'linear-gradient(145deg,#1d7a4f,#0f4d30 55%,#c9a227)' },
  { id: 'pordosol', name: 'Pôr do Sol', frame: 'linear-gradient(145deg,#e08a4c,#b8543f 55%,#6b3a5c)' },
  { id: 'grafite', name: 'Grafite do Morro', frame: 'repeating-linear-gradient(45deg,#4a7a8c 0 18px,#b8543f 18px 36px,#d9a441 36px 54px,#4a7a5c 54px 72px)' },
  { id: 'praia', name: 'Azul Praia', frame: 'linear-gradient(160deg,#7fb3b0,#3f7a8c 60%,#2c4a66)' },
  { id: 'fosco', name: 'Preto Fosco', frame: 'linear-gradient(145deg,#3a3a3c,#17181a)' },
] as const;
const WALLPAPERS = [
  { id: 'favela', name: 'Morro ao Pôr do Sol' },
  { id: 'praia', name: 'Calçadão da Praia' },
  { id: 'cidade', name: 'Cidade Viva' },
  { id: 'noite', name: 'Morro à Noite' },
] as const;

/** Papel de parede brasileiro desenhado (arte original em SVG). */
function WallpaperArt({ id }: { id: string }) {
  const houses = (base: number, colors: string[]) => colors.map((c, i) => (
    <g key={i}>
      <rect x={18 + i * 52} y={base - 34 - (i % 3) * 22} width="46" height={34 + (i % 3) * 22} fill={c} />
      <rect x={26 + i * 52} y={base - 26 - (i % 3) * 22} width="9" height="11" fill="#f7e3ac" />
      <rect x={42 + i * 52} y={base - 26 - (i % 3) * 22} width="9" height="11" fill="#2c343c" />
      <rect x={30 + i * 52} y={base - 46 - (i % 3) * 22} width="16" height="10" rx="2" fill="#3f7ab5" />
    </g>
  ));
  if (id === 'praia') return (
    <svg viewBox="0 0 640 360" className="absolute inset-0 h-full w-full" preserveAspectRatio="xMidYMid slice" aria-hidden>
      <rect width="640" height="360" fill="#a8c8c4" />
      <circle cx="540" cy="64" r="34" fill="#f2d492" />
      <rect y="150" width="640" height="86" fill="#5d8f96" />
      <rect y="236" width="640" height="40" fill="#e8d5a8" />
      {Array.from({ length: 16 }, (_, i) => (
        <path key={i} d={`M0 ${282 + i * 5} Q 160 ${268 + i * 5} 320 ${282 + i * 5} T 640 ${282 + i * 5}`}
          stroke={i % 2 ? '#3c3a36' : '#e9e2d2'} strokeWidth="5" fill="none" />
      ))}
      <path d="M96 236 q6-64 34-92 M130 144 q-34-18-58-4 M130 144 q30-26 58-16 M130 144 q2-34-20-52"
        stroke="#4a6b35" strokeWidth="9" fill="none" strokeLinecap="round" />
    </svg>
  );
  if (id === 'cidade') return (
    <svg viewBox="0 0 640 360" className="absolute inset-0 h-full w-full" preserveAspectRatio="xMidYMid slice" aria-hidden>
      <rect width="640" height="360" fill="#b9c4c2" />
      <circle cx="96" cy="58" r="30" fill="#f2d492" />
      {[70, 150, 240, 350, 450, 540].map((x, i) => (
        <g key={x}>
          <rect x={x} y={92 + (i % 3) * 34} width="74" height={268 - (i % 3) * 34}
            fill={['#c9b896', '#a8b0a4', '#c4a284', '#9aa8b4', '#cbb59a', '#b4a894'][i]} />
          {Array.from({ length: 12 }, (_, k) => (
            <rect key={k} x={x + 10 + (k % 3) * 22} y={112 + (i % 3) * 34 + Math.floor(k / 3) * 42}
              width="13" height="18" fill={k % 4 === 0 ? '#f7e3ac' : '#46525e'} />
          ))}
        </g>
      ))}
      <rect y="318" width="640" height="42" fill="#4a463f" />
      <rect y="336" width="640" height="5" fill="#c9a227" />
    </svg>
  );
  const night = id === 'noite';
  return (
    <svg viewBox="0 0 640 360" className="absolute inset-0 h-full w-full" preserveAspectRatio="xMidYMid slice" aria-hidden>
      <rect width="640" height="360" fill={night ? '#26324a' : '#e0a878'} />
      <circle cx="500" cy={night ? 62 : 118} r={night ? 24 : 44} fill={night ? '#e9e2d2' : '#f7c873'} />
      <path d="M0 360 L120 190 L300 130 L470 150 L640 230 L640 360 Z" fill={night ? '#33402e' : '#6d7a4a'} />
      {houses(300, night
        ? ['#7a5a4c', '#54677d', '#7a6a7d', '#5c7263', '#8a7350', '#6b5a72', '#4f6b66', '#7d5f52', '#5a6b7d', '#72624e', '#63586e', '#54705f']
        : ['#d98a4b', '#6b9bb5', '#c97b9a', '#7ba05b', '#d9c25b', '#c96a5b', '#8b7bb5', '#5ba08f', '#d9a05b', '#7d9bb5', '#c98a6b', '#8fae6b'])}
      <rect y="330" width="640" height="30" fill={night ? '#2c2a27' : '#4a463f'} />
      <rect y="343" width="640" height="4" fill="#c9a227" />
    </svg>
  );
}
const KEY = 'terra-brasil-celular-v1';
const SEED_POSTS: Post[] = [
  { id: 'p1', user: '@prefeitura.vilabrasil', emoji: '🏛️', text: 'Praça da prefeitura reformada! 🌳 Venham conhecer.', likes: 128, comments: ['Ficou linda!'] },
  { id: 'p2', user: '@morro.da.esperanca', emoji: '🏘️', text: 'Calçadão do Morro cheio de vida hoje! Baile sábado no palco 🎶', likes: 342, comments: ['Eu vou!'] },
  { id: 'p3', user: '@shopping.vilabrasil', emoji: '🛍️', text: 'Cinema Luz com filme novo e praça de alimentação aberta 🍿', likes: 210, comments: [] },
  { id: 'p4', user: '@casa.das.armas', emoji: '🎯', text: 'Chegou munição nova. Preço justo, soldado!', likes: 87, comments: [] },
];
function load(): PhoneData {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PhoneData>;
      return {
        messages: parsed.messages ?? {}, posts: parsed.posts ?? SEED_POSTS,
        photos: parsed.photos ?? [], followers: parsed.followers ?? 37,
        caseId: parsed.caseId, wallpaperId: parsed.wallpaperId,
        airplane: parsed.airplane, brightness: parsed.brightness, battery: parsed.battery,
      };
    }
  } catch { /* novo */ }
  return { messages: {}, posts: SEED_POSTS, photos: [], followers: 37 };
}

export function PhoneModal(props: {
  onClose: () => void;
  capturePhoto: (front: boolean) => string | null;
  onCallEffect: (contactId: string) => void;
  onAcceptMission: (missionId: string) => void;
  getBank: () => { cash: number; bankBalance: number; transactions: { label: string; amount: number; at: string }[] };
  onBankTransfer: (mode: 'deposit' | 'withdraw', amount: number) => { success: boolean; message: string };
  onTransferNpc: (name: string, amount: number) => { success: boolean; message: string };
  clockLabel?: string;
  weatherLabel?: string;
  respect?: number;
  protagonistName?: string;
}) {
  const [data, setData] = useState<PhoneData>(load);
  const [tab, setTab] = useState<'inicio' | 'contatos' | 'mensagens' | 'missoes' | 'insta' | 'camera' | 'voz' | 'banco' | 'mapa' | 'config'>('inicio');
  const [notif, setNotif] = useState<{ icon: string; title: string; text: string; app: typeof tab } | null>(null);
  const [charging, setCharging] = useState(false);
  const [chat, setChat] = useState<Contact | null>(null);
  const [draft, setDraft] = useState('');
  const [call, setCall] = useState<{ contact: Contact; video: boolean; front: boolean; seconds: number; line: number } | null>(null);
  const [frontCam, setFrontCam] = useState(false);
  const [lastPhoto, setLastPhoto] = useState<string | null>(null);
  const [micMsg, setMicMsg] = useState('');
  const [commentDraft, setCommentDraft] = useState<Record<string, string>>({});
  const [bank, setBank] = useState(props.getBank);
  const [bankAmount, setBankAmount] = useState('100');
  const [bankMsg, setBankMsg] = useState('');
  const save = (next: PhoneData) => { setData(next); try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* cheio */ } };

  // Bateria descarrega devagar usando / carrega no carregador (salva)
  useEffect(() => {
    const t = setInterval(() => {
      setData((cur) => {
        const battery = Math.max(3, Math.min(100, (cur.battery ?? 86) + (charging ? 2 : -1)));
        const next = { ...cur, battery };
        try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* */ }
        return next;
      });
    }, charging ? 4000 : 45000);
    return () => clearInterval(t);
  }, [charging]);

  // Notificação chegando (mensagem/missão/banco) com vibração visual
  useEffect(() => {
    const options = [
      { icon: '💬', title: 'Marquinhos', text: 'Bora jogar bola na quadra do Morro? ⚽', app: 'mensagens' as const },
      { icon: '🎯', title: 'Prefeitura', text: 'Nova missão disponível pra você!', app: 'missoes' as const },
      { icon: '🏦', title: 'Banco Terra', text: 'Seu extrato foi atualizado.', app: 'banco' as const },
    ];
    const t = setTimeout(() => {
      setNotif(options[Math.floor(Math.random() * options.length)]);
      try { navigator.vibrate?.(70); } catch { /* sem vibração */ }
      try {
        const AC = window.AudioContext;
        if (AC) {
          const ctx = new AC();
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.frequency.value = 880;
          gain.gain.value = 0.04;
          osc.connect(gain).connect(ctx.destination);
          osc.start();
          osc.stop(ctx.currentTime + 0.14);
        }
      } catch { /* sem som */ }
    }, 1600);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!notif) return;
    const t = setTimeout(() => setNotif(null), 6000);
    return () => clearTimeout(t);
  }, [notif]);

  useEffect(() => {
    if (!call) return;
    const t = setInterval(() => setCall((c) => c ? { ...c, seconds: c.seconds + 1, line: Math.min(c.contact.lines.length - 1, Math.floor((c.seconds + 1) / 4)) } : c), 1000);
    return () => clearInterval(t);
  }, [call?.contact.id]);

  const speak = (text: string) => {
    try {
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text);
        u.lang = 'pt-BR';
        window.speechSynthesis.speak(u);
      }
    } catch { /* sem voz */ }
  };
  const startCall = (contact: Contact, video: boolean) => {
    if (data.airplane) {
      setNotif({ icon: '✈️', title: 'Modo avião ligado', text: 'Ligações desligadas. Desliga o modo avião nas Configurações.', app: 'config' });
      return;
    }
    setCall({ contact, video, front: true, seconds: 0, line: 0 });
    speak(contact.lines[0]);
    props.onCallEffect(contact.id);
  };
  const sendMsg = () => {
    if (data.airplane) {
      setNotif({ icon: '✈️', title: 'Modo avião ligado', text: 'Mensagens não saem no modo avião.', app: 'config' });
      return;
    }
    if (!chat || !draft.trim()) return;
    const msgs = [...(data.messages[chat.id] ?? []), { from: 'me' as const, text: draft.trim() }];
    save({ ...data, messages: { ...data.messages, [chat.id]: msgs } });
    setDraft('');
    setTimeout(() => {
      setData((cur) => {
        const next = { ...cur, messages: { ...cur.messages, [chat.id]: [...(cur.messages[chat.id] ?? []), { from: 'npc' as const, text: chat.reply }] } };
        try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* */ }
        return next;
      });
      setNotif({ icon: '💬', title: chat.name, text: chat.reply, app: 'mensagens' });
      try { navigator.vibrate?.(50); } catch { /* */ }
    }, 900);
  };
  const takePhoto = (front: boolean) => {
    const photo = props.capturePhoto(front);
    if (!photo) return;
    setLastPhoto(photo);
    save({ ...data, photos: [photo, ...data.photos].slice(0, 12) });
  };
  const postPhoto = (photo: string) => {
    save({ ...data, followers: data.followers + 3, posts: [{ id: `me${Date.now()}`, user: '@voce', emoji: '📸', text: 'Foto tirada na cidade! 📍 Terra Brasil', photo, likes: 0, comments: [] }, ...data.posts] });
    setTab('insta');
  };
  const testMic = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop());
      setMicMsg('✅ Microfone funcionando! (teste local)');
    } catch {
      setMicMsg('⚠️ Microfone sem permissão neste aparelho/navegador.');
    }
  };

  const btn = 'rounded-xl bg-stone-800 px-3 py-2.5 text-sm font-bold text-white active:bg-stone-700';
  const caseStyle = CASES.find((c) => c.id === data.caseId) ?? CASES[0];
  const wallpaperId = data.wallpaperId ?? 'favela';
  const battery = Math.round(data.battery ?? 86);
  const APPS = [
    { id: 'contatos' as const, label: 'Contatos', icon: Users, bg: 'linear-gradient(145deg,#3f7ab5,#2c4a66)' },
    { id: 'mensagens' as const, label: 'Mensagens', icon: MessageCircle, bg: 'linear-gradient(145deg,#3fae6b,#1d7a4f)' },
    { id: 'missoes' as const, label: 'Missões', icon: Target, bg: 'linear-gradient(145deg,#d9a441,#b8543f)' },
    { id: 'insta' as const, label: 'Insta da Cidade', icon: Camera, bg: 'linear-gradient(145deg,#c97b9a,#7a4a8c)' },
    { id: 'camera' as const, label: 'Câmera', icon: Camera, bg: 'linear-gradient(145deg,#5a6672,#2c343c)' },
    { id: 'banco' as const, label: 'Banco Terra', icon: Landmark, bg: 'linear-gradient(145deg,#2c8a7a,#14524a)' },
    { id: 'mapa' as const, label: 'Mapa', icon: MapPin, bg: 'linear-gradient(145deg,#7ba05b,#4a6b35)' },
    { id: 'voz' as const, label: 'Voz', icon: Mic, bg: 'linear-gradient(145deg,#8b7bb5,#544a7a)' },
    { id: 'config' as const, label: 'Configurações', icon: Settings, bg: 'linear-gradient(145deg,#8a8f96,#4a4e54)' },
  ];
  const APP_TITLES: Record<string, string> = {
    contatos: '👥 Contatos', mensagens: '💬 Mensagens', missoes: '🎯 Missões',
    insta: '📸 Insta da Cidade', camera: '📷 Câmera', voz: '🎙️ Voz',
    banco: '🏦 Banco Terra', mapa: '🗺️ Mapa da Cidade', config: '⚙️ Configurações',
  };
  return (
    <div className="pointer-events-none fixed inset-0 z-50 flex items-end justify-end" role="dialog" aria-label="Celular">
      {/* Celular ancorado no LADO DIREITO (referência do Gilberto 17/12):
          aparelho vertical na faixa direita, jogo visível atrás/à esquerda,
          sem mão segurando e sem tela cheia no meio. */}
      <div className="pointer-events-auto relative mb-1 mr-1.5 h-[97vh] w-[min(33vw,330px)] min-w-[262px] rounded-[2.1rem] p-[8px] shadow-2xl"
        style={{ background: caseStyle.frame }}>
        <span className="absolute -right-[3px] top-24 h-16 w-[4px] rounded bg-stone-900/80" aria-hidden />
        <span className="absolute -right-[3px] top-44 h-10 w-[4px] rounded bg-stone-900/80" aria-hidden />
        <div className="relative flex h-full flex-col overflow-hidden rounded-[1.9rem] bg-[#10161d] text-stone-100"
          style={{ filter: `brightness(${data.brightness ?? 1})` }}>
          {/* Câmera frontal furinho */}
          <span className="absolute left-4 top-2 z-30 h-3.5 w-3.5 rounded-full bg-black ring-2 ring-stone-700/70" aria-hidden>
            <span className="absolute left-[3px] top-[3px] h-1.5 w-1.5 rounded-full bg-sky-900" />
          </span>
          {/* Barra de status */}
          <div className="relative z-20 flex items-center justify-between bg-black/35 px-4 py-1.5 pl-11 text-[11px] font-bold">
            <span>{props.clockLabel ?? '12:00'} · Terra Brasil</span>
            <span className="flex items-center gap-2">
              {data.airplane ? <Plane className="h-3.5 w-3.5 text-amber-300" /> : (
                <>
                  <span className="flex items-end gap-[2px]" aria-label="Sinal">
                    {[4, 6, 8, 10].map((h) => <span key={h} className="w-[3px] rounded bg-white" style={{ height: h }} />)}
                  </span>
                  <Wifi className="h-3.5 w-3.5" />
                </>
              )}
              <span>{charging ? '⚡' : ''}{battery}%</span>
              <span className="relative h-3 w-6 rounded border border-white/80">
                <span className={`absolute inset-[1px] rounded-sm ${battery < 20 ? 'bg-red-500' : 'bg-emerald-400'}`}
                  style={{ width: `${Math.max(8, battery - 4)}%` }} />
              </span>
              <button type="button" aria-label="Fechar celular" onClick={props.onClose}
                className="rounded-md bg-white/15 p-1"><X className="h-3.5 w-3.5" /></button>
            </span>
          </div>
          {/* Notificação chegando */}
          {notif && (
            <button type="button"
              onClick={() => { setTab(notif.app); setNotif(null); }}
              className="absolute inset-x-3 top-10 z-40 flex items-center gap-3 rounded-2xl bg-white/95 p-3 text-left text-stone-900 shadow-2xl">
              <span className="text-2xl">{notif.icon}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-black">{notif.title}</span>
                <span className="block truncate text-xs">{notif.text}</span>
              </span>
              <span className="text-[10px] font-bold text-stone-500">agora</span>
            </button>
          )}
        {call ? (
          <div className="flex flex-1 flex-col items-center gap-3 overflow-y-auto p-4">
            <div className="text-sm text-stone-300">{call.video ? '📹 Ligação de vídeo' : '📞 Ligação'} · {String(Math.floor(call.seconds / 60)).padStart(2, '0')}:{String(call.seconds % 60).padStart(2, '0')}</div>
            {call.video ? (
              <div className="grid w-full grid-cols-1 gap-3">
                <div className="flex aspect-[4/3] flex-col items-center justify-center rounded-2xl" style={{ background: call.contact.color }}>
                  <span className="text-6xl">{call.contact.emoji}</span>
                  <span className="mt-1 text-sm font-bold">{call.contact.name}</span>
                  <span className="text-xs opacity-80">falando…</span>
                </div>
                <div className="relative overflow-hidden rounded-2xl bg-stone-800">
                  {lastPhoto && call.front ? <img src={lastPhoto} alt="Sua câmera" className="h-full w-full object-cover" /> :
                    <div className="flex aspect-[4/3] flex-col items-center justify-center"><span className="text-5xl">{call.front ? '🤳' : '📷'}</span>
                    <span className="text-xs">{call.front ? 'Câmera frontal (você)' : 'Câmera traseira'}</span></div>}
                </div>
              </div>
            ) : (
              <div className="flex h-32 w-32 items-center justify-center rounded-full text-6xl" style={{ background: call.contact.color }}>{call.contact.emoji}</div>
            )}
            <div className="text-lg font-bold">{call.contact.name}</div>
            <p className="max-w-md rounded-xl bg-stone-800 px-4 py-2 text-center text-sm">“{call.contact.lines[call.line]}”</p>
            <div className="flex gap-3">
              {call.video && (
                <button type="button" className={btn} onClick={() => { const f = !call.front; setCall({ ...call, front: f }); takePhoto(f); }}>
                  <RefreshCcw className="mr-1 inline h-4 w-4" />Trocar câmera
                </button>
              )}
              <button type="button" className="rounded-xl bg-red-600 px-5 py-2.5 text-sm font-bold text-white" onClick={() => setCall(null)}>
                <Phone className="mr-1 inline h-4 w-4" />Desligar
              </button>
            </div>
            <p className="text-[11px] text-stone-500">Ligação com personagem do jogo. Voz com jogador real é fase online futura.</p>
          </div>
        ) : tab === 'inicio' ? (
          <div className="relative flex-1 overflow-hidden">
            <WallpaperArt id={wallpaperId} />
            <div className="relative flex h-full flex-col overflow-y-auto px-3 py-2">
              <div className="flex flex-col gap-2 text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)]">
                <div>
                  <div className="text-3xl font-black leading-none">{props.clockLabel ?? '12:00'}</div>
                  <div className="mt-1 text-sm font-bold capitalize">
                    {new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}
                  </div>
                  <div className="text-xs font-bold opacity-90">
                    📍 Vila Brasil{props.weatherLabel ? ` · ${props.weatherLabel}` : ''} · {data.followers} seguidores
                  </div>
                </div>
                <div className="flex items-center justify-between rounded-2xl bg-black/35 px-3 py-1.5 backdrop-blur-sm">
                  <span className="text-[10px] font-bold opacity-80">🏦 BANCO TERRA</span>
                  <span className="text-base font-black">R$ {bank.bankBalance.toLocaleString('pt-BR')}</span>
                  <span className="text-[10px]">💵 R$ {bank.cash.toLocaleString('pt-BR')}</span>
                </div>
              </div>
              <div className="mt-auto grid grid-cols-3 gap-x-2 gap-y-1.5 pt-1.5">
                {APPS.map((app) => (
                  <button key={app.id} type="button" onClick={() => setTab(app.id)}
                    className="flex flex-col items-center gap-1 active:scale-95">
                    <span className="flex h-10 w-10 items-center justify-center rounded-[1rem] shadow-lg ring-1 ring-white/30"
                      style={{ background: app.bg }}>
                      <app.icon className="h-6 w-6 text-white" />
                    </span>
                    <span className="max-w-[76px] text-center text-[10px] font-bold leading-tight text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.8)]">
                      {app.label}
                    </span>
                  </button>
                ))}
              </div>
              <div className="mx-auto mt-2 hidden gap-3 rounded-[1.4rem] bg-black/35 px-3 py-2 backdrop-blur-sm">
                {APPS.slice(0, 4).map((app) => (
                  <button key={app.id} type="button" aria-label={app.label} onClick={() => setTab(app.id)}
                    className="flex h-11 w-11 items-center justify-center rounded-xl active:scale-95"
                    style={{ background: app.bg }}>
                    <app.icon className="h-5 w-5 text-white" />
                  </button>
                ))}
              </div>
              <div className="mx-auto mt-2 h-1 w-28 rounded-full bg-white/80" aria-hidden />
            </div>
          </div>
        ) : (
          <>
            <div className="flex items-center gap-2 bg-stone-900/90 px-3 py-2">
              <button type="button" onClick={() => setTab('inicio')}
                className="rounded-lg bg-stone-800 px-3 py-2 text-xs font-bold">← Início</button>
              <span className="flex-1 text-sm font-black">{APP_TITLES[tab]}</span>
              {data.airplane && <span className="rounded-lg bg-amber-400 px-2 py-1 text-[10px] font-black text-stone-950">✈️ MODO AVIÃO</span>}
            </div>
            <div className="flex-1 overflow-y-auto p-3">
              {tab === 'contatos' && (
                <div className="grid grid-cols-1 gap-2">
                  {CONTACTS.map((c) => (
                    <div key={c.id} className="flex items-center gap-3 rounded-2xl bg-stone-900 p-3">
                      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-2xl" style={{ background: c.color }}>{c.emoji}</span>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-bold">{c.name}</div>
                        <div className="truncate text-xs text-stone-400">{c.role}</div>
                      </div>
                      <button type="button" aria-label={`Ligar para ${c.name}`} className="rounded-lg bg-emerald-600 p-2.5" onClick={() => startCall(c, false)}><Phone className="h-4 w-4" /></button>
                      <button type="button" aria-label={`Vídeo com ${c.name}`} className="rounded-lg bg-sky-600 p-2.5" onClick={() => startCall(c, true)}><Video className="h-4 w-4" /></button>
                      <button type="button" aria-label={`Mensagem para ${c.name}`} className="rounded-lg bg-stone-700 p-2.5" onClick={() => { setChat(c); setTab('mensagens'); }}><MessageCircle className="h-4 w-4" /></button>
                    </div>
                  ))}
                </div>
              )}
              {tab === 'mensagens' && (
                chat ? (
                  <div className="flex flex-col gap-2">
                    <button type="button" className="self-start text-xs font-bold text-amber-300" onClick={() => setChat(null)}>← Conversas</button>
                    <div className="text-sm font-bold">{chat.emoji} {chat.name}</div>
                    <div className="flex min-h-40 flex-col gap-1.5 rounded-2xl bg-stone-900 p-3">
                      {(data.messages[chat.id] ?? []).map((m, i) => (
                        <span key={i} className={`max-w-[80%] rounded-2xl px-3 py-1.5 text-sm ${m.from === 'me' ? 'self-end bg-emerald-700' : 'self-start bg-stone-700'}`}>{m.text}</span>
                      ))}
                      {!(data.messages[chat.id]?.length) && <span className="text-xs text-stone-500">Manda a primeira mensagem!</span>}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {['👍 Beleza!', '😂 kkk', '📍 Tô chegando', '💰 Quanto custa?', '🙏 Obrigado!'].map((q) => (
                        <button key={q} type="button" onClick={() => setDraft(q)}
                          className="rounded-full bg-stone-800 px-3 py-1.5 text-xs font-bold">{q}</button>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <input value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && sendMsg()}
                        placeholder="Escreve aqui…" className="flex-1 rounded-xl bg-stone-800 px-3 py-2.5 text-sm outline-none" />
                      <button type="button" className="rounded-xl bg-emerald-600 px-4 py-2.5 font-bold" onClick={sendMsg}><Send className="h-4 w-4" /></button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col gap-2">
                    {CONTACTS.map((c) => (
                      <button key={c.id} type="button" onClick={() => setChat(c)} className="flex items-center gap-3 rounded-2xl bg-stone-900 p-3 text-left">
                        <span className="flex h-10 w-10 items-center justify-center rounded-full text-xl" style={{ background: c.color }}>{c.emoji}</span>
                        <span className="flex-1"><span className="block text-sm font-bold">{c.name}</span>
                        <span className="block truncate text-xs text-stone-400">{data.messages[c.id]?.at(-1)?.text ?? 'Toque pra conversar'}</span></span>
                      </button>
                    ))}
                  </div>
                )
              )}
              {tab === 'missoes' && (
                <div className="flex flex-col gap-2">
                  {[...MISSOES_HISTORIA, ...MISSIONS].slice(0, 8).map((m) => (
                    <div key={m.id} className="flex items-center gap-3 rounded-2xl bg-stone-900 p-3">
                      <div className="flex-1">
                        <div className="text-sm font-bold">🎯 {m.title}</div>
                        <div className="text-xs text-stone-400">{m.giver} · recompensa R$ {m.rewardCash}{(m.rewardRespect ?? 0) > 0 ? ` · ⭐+${m.rewardRespect} respeito` : ''}</div>
                      </div>
                      <button type="button" className="rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-bold text-stone-950"
                        onClick={() => { props.onAcceptMission(m.id); props.onClose(); }}>Aceitar</button>
                    </div>
                  ))}
                  <p className="text-xs text-stone-400" data-testid="phone-respect">⭐ Respeito do {props.protagonistName ?? PROTAGONISTA.nome}: <b className="text-amber-300">{props.respect ?? 0}</b> — ganha cumprindo as missões da história.</p>
                  <p className="text-xs text-stone-500">Trabalhos (SAMU, bombeiro, entregador…) ficam no painel de Trabalhos do jogo.</p>
                </div>
              )}
              {tab === 'insta' && (
                <div className="flex flex-col gap-3">
                  <div className="text-sm font-bold">📸 Insta da Cidade <span className="font-normal text-stone-400">· {data.followers} seguidores</span></div>
                  {data.posts.map((post) => (
                    <div key={post.id} className="rounded-2xl bg-stone-900 p-3">
                      <div className="text-sm font-bold">{post.emoji} {post.user}</div>
                      {post.photo && <img src={post.photo} alt="Foto do post" className="mt-2 w-full rounded-xl object-cover" />}
                      <p className="mt-1.5 text-sm">{post.text}</p>
                      <div className="mt-2 flex items-center gap-2">
                        <button type="button" className="rounded-lg bg-stone-800 px-3 py-1.5 text-xs font-bold"
                          onClick={() => save({ ...data, posts: data.posts.map((p) => p.id === post.id ? { ...p, liked: !p.liked, likes: p.likes + (p.liked ? -1 : 1) } : p) })}>
                          {post.liked ? '❤️' : '🤍'} {post.likes}
                        </button>
                        <input value={commentDraft[post.id] ?? ''} placeholder="Comentar…"
                          onChange={(e) => setCommentDraft({ ...commentDraft, [post.id]: e.target.value })}
                          className="flex-1 rounded-lg bg-stone-800 px-2.5 py-1.5 text-xs outline-none" />
                        <button type="button" className="rounded-lg bg-sky-700 px-3 py-1.5 text-xs font-bold"
                          onClick={() => { const t = (commentDraft[post.id] ?? '').trim(); if (!t) return;
                            save({ ...data, posts: data.posts.map((p) => p.id === post.id ? { ...p, comments: [...p.comments, `Você: ${t}`] } : p) });
                            setCommentDraft({ ...commentDraft, [post.id]: '' }); }}>Enviar</button>
                      </div>
                      {post.comments.map((c, i) => <div key={i} className="mt-1 text-xs text-stone-400">💬 {c}</div>)}
                    </div>
                  ))}
                </div>
              )}
              {tab === 'camera' && (
                <div className="flex flex-col items-center gap-3">
                  <div className="flex gap-2">
                    <button type="button" className={btn} onClick={() => setFrontCam(false)}>📷 Traseira</button>
                    <button type="button" className={btn} onClick={() => setFrontCam(true)}>🤳 Frontal / Selfie</button>
                  </div>
                  <p className="text-xs text-stone-400">{frontCam ? 'Selfie: você de frente, com a cidade atrás.' : 'Traseira: foto do que está na sua frente no jogo.'}</p>
                  <button type="button" className="rounded-full bg-white px-6 py-3 font-bold text-stone-950" onClick={() => takePhoto(frontCam)}>
                    <Camera className="mr-1 inline h-5 w-5" />Tirar foto
                  </button>
                  {lastPhoto && (
                    <>
                      <img src={lastPhoto} alt="Foto tirada" className="w-full max-w-md rounded-2xl" />
                      <button type="button" className="rounded-xl bg-pink-600 px-5 py-2.5 font-bold" onClick={() => postPhoto(lastPhoto)}>Postar no Insta da Cidade</button>
                    </>
                  )}
                  {data.photos.length > 0 && (
                    <div className="grid w-full grid-cols-3 gap-2">
                      {data.photos.map((ph, i) => <img key={i} src={ph} alt={`Foto ${i + 1}`} className="rounded-xl object-cover" />)}
                    </div>
                  )}
                </div>
              )}
              {tab === 'banco' && (
                <div className="flex flex-col gap-3">
                  <div className="rounded-3xl bg-gradient-to-br from-emerald-700 to-teal-900 p-4">
                    <div className="text-sm font-bold">🏦 Banco Terra</div>
                    <div className="mt-2 text-xs opacity-80">Saldo na conta (seguro: não perde ao morrer/ser preso)</div>
                    <div className="text-3xl font-black">R$ {bank.bankBalance.toLocaleString('pt-BR')}</div>
                    <div className="mt-1 text-sm">💵 No bolso: R$ {bank.cash.toLocaleString('pt-BR')}</div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {[50, 100, 250, 500].map((v) => (
                      <button key={v} type="button" className={btn} onClick={() => setBankAmount(String(v))}>R$ {v}</button>
                    ))}
                    <input value={bankAmount} inputMode="numeric" onChange={(e) => setBankAmount(e.target.value.replace(/\D/g, ''))}
                      className="w-28 rounded-xl bg-stone-800 px-3 py-2.5 text-center font-bold outline-none" aria-label="Valor" />
                  </div>
                  <div className="flex flex-col gap-2">
                    <button type="button" className="rounded-xl bg-emerald-600 py-3 font-bold"
                      onClick={() => { const r = props.onBankTransfer('deposit', Number(bankAmount) || 0); setBankMsg(r.message); setBank(props.getBank()); }}>Depositar</button>
                    <button type="button" className="rounded-xl bg-sky-600 py-3 font-bold"
                      onClick={() => { const r = props.onBankTransfer('withdraw', Number(bankAmount) || 0); setBankMsg(r.message); setBank(props.getBank()); }}>Sacar</button>
                    <button type="button" className="rounded-xl bg-amber-500 py-3 font-bold text-stone-950"
                      onClick={() => { const r = props.onTransferNpc('Marquinhos', Number(bankAmount) || 0); setBankMsg(r.message); setBank(props.getBank()); }}>Transferir p/ Marquinhos</button>
                  </div>
                  {bankMsg && <p className="rounded-xl bg-stone-900 px-3 py-2 text-sm">{bankMsg}</p>}
                  <div className="rounded-2xl bg-stone-900 p-3">
                    <div className="mb-2 text-sm font-bold">Extrato</div>
                    {bank.transactions.length === 0 && <p className="text-xs text-stone-500">Nenhuma movimentação ainda. Deposita, saca ou compra algo!</p>}
                    {bank.transactions.map((t, i) => (
                      <div key={i} className="flex justify-between border-b border-stone-800 py-1.5 text-sm last:border-0">
                        <span>{t.label} <span className="text-xs text-stone-500">{t.at}</span></span>
                        <span className={t.amount >= 0 ? 'font-bold text-emerald-400' : 'font-bold text-red-400'}>
                          {t.amount >= 0 ? '+' : '−'} R$ {Math.abs(t.amount).toLocaleString('pt-BR')}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {tab === 'mapa' && (
                <div className="flex flex-col gap-2">
                  <p className="text-xs text-stone-400">Lugares da cidade. No jogo, busca pelo nome no GPS (tecla/botão de mapa).</p>
                  {[
                    ['🏘️', 'Morro da Esperança', 'Favela, calçadão, baile e checkpoint'],
                    ['🛍️', 'Shopping Vila Brasil', 'Cinema Luz e praça de alimentação'],
                    ['🏛️', 'Prefeitura', 'Prefeito Valter e praça'],
                    ['🎯', 'Casa das Armas', 'Espingarda, rifle, colete e munição'],
                    ['🏖️', 'Praia / Calçadão', 'Porto das Palmeiras'],
                    ['✈️', 'Aeroporto Vila Brasil', 'Avião e heliponto'],
                    ['🏥', 'Hospital / SAMU', 'Trabalho de médico'],
                    ['🚒', 'Quartel 193', 'Trabalho de bombeiro'],
                  ].map(([emoji, name, desc]) => (
                    <div key={name} className="flex items-center gap-3 rounded-2xl bg-stone-900 p-3">
                      <span className="text-2xl">{emoji}</span>
                      <span className="flex-1">
                        <span className="block text-sm font-bold">{name}</span>
                        <span className="block text-xs text-stone-400">{desc}</span>
                      </span>
                      <MapPin className="h-4 w-4 text-amber-300" />
                    </div>
                  ))}
                </div>
              )}
              {tab === 'config' && (
                <div className="flex flex-col gap-4">
                  <div>
                    <div className="mb-2 text-sm font-black">🎨 Capinha do aparelho</div>
                    <div className="flex flex-wrap gap-2">
                      {CASES.map((c) => (
                        <button key={c.id} type="button" onClick={() => save({ ...data, caseId: c.id })}
                          className={`flex items-center gap-2 rounded-2xl px-3 py-2.5 text-xs font-bold ring-2 ${caseStyle.id === c.id ? 'bg-amber-400 text-stone-950 ring-amber-200' : 'bg-stone-900 ring-transparent'}`}>
                          <span className="h-7 w-5 rounded-md ring-1 ring-white/40" style={{ background: c.frame }} />
                          {c.name}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="mb-2 text-sm font-black">🖼️ Papel de parede</div>
                    <div className="grid grid-cols-2 gap-2">
                      {WALLPAPERS.map((w) => (
                        <button key={w.id} type="button" onClick={() => save({ ...data, wallpaperId: w.id })}
                          className={`relative h-20 overflow-hidden rounded-2xl text-left ring-2 ${wallpaperId === w.id ? 'ring-amber-300' : 'ring-transparent'}`}>
                          <WallpaperArt id={w.id} />
                          <span className="absolute bottom-1 left-2 text-[10px] font-black text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]">{w.name}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center justify-between rounded-2xl bg-stone-900 p-3">
                    <span className="text-sm font-bold">✈️ Modo avião
                      <span className="block text-xs font-normal text-stone-400">Desliga ligações, mensagens e online</span>
                    </span>
                    <button type="button" aria-label="Alternar modo avião"
                      onClick={() => save({ ...data, airplane: !data.airplane })}
                      className={`h-9 w-16 rounded-full p-1 transition-colors ${data.airplane ? 'bg-amber-400' : 'bg-stone-700'}`}>
                      <span className={`block h-7 w-7 rounded-full bg-white transition-transform ${data.airplane ? 'translate-x-7' : ''}`} />
                    </button>
                  </div>
                  <div className="rounded-2xl bg-stone-900 p-3">
                    <div className="mb-2 flex justify-between text-sm font-bold">
                      <span>☀️ Brilho da tela</span><span>{Math.round((data.brightness ?? 1) * 100)}%</span>
                    </div>
                    <input type="range" min={55} max={125} value={Math.round((data.brightness ?? 1) * 100)}
                      aria-label="Brilho da tela do celular"
                      onChange={(e) => save({ ...data, brightness: Number(e.target.value) / 100 })}
                      className="w-full accent-amber-400" />
                  </div>
                  <div className="flex items-center justify-between rounded-2xl bg-stone-900 p-3">
                    <span className="text-sm font-bold">🔋 Bateria: {battery}%
                      <span className="block text-xs font-normal text-stone-400">
                        {charging ? 'Carregando…' : 'Descarrega devagar enquanto usa'}
                      </span>
                    </span>
                    <button type="button" onClick={() => setCharging(!charging)}
                      className={`rounded-xl px-4 py-2.5 text-sm font-bold ${charging ? 'bg-emerald-500 text-stone-950' : 'bg-stone-800'}`}>
                      {charging ? '⚡ Carregando' : '🔌 Carregar'}
                    </button>
                  </div>
                  <p className="text-xs text-stone-500">Capinha, papel de parede, brilho e bateria ficam salvos ao fechar e reabrir.</p>
                </div>
              )}
              {tab === 'voz' && (
                <div className="flex flex-col gap-3 rounded-2xl bg-stone-900 p-4 text-sm">
                  <p>🎙️ <b>Voz de aproximação:</b> moradores perto de você falam de verdade no jogo, com legenda e volume conforme a distância. Chega perto de alguém pra ouvir!</p>
                  <p className="text-stone-400">Voz com jogador real de outro aparelho precisa de servidor online — é fase futura, não fingimos que já tem.</p>
                  <button type="button" className={btn} onClick={() => void testMic()}><Mic className="mr-1 inline h-4 w-4" />Testar meu microfone</button>
                  {micMsg && <p>{micMsg}</p>}
                </div>
              )}
            </div>
          </>
                )}
        </div>
      </div>
    </div>
  );
}
