import { useState } from 'react';
import { Palette, ShieldAlert, ShoppingBag, Wallet, X } from 'lucide-react';
import {
  CharacterCustomization,
  PlayerProfile,
  ShopItem,
  ShopType,
  WorldLocation,
} from '../game/types';
import { getShopItemsByType, weaponIdOfItem } from '../game/worldLogic';

interface ShopAndCustomizeModalProps {
  initialLocation: WorldLocation | null;
  profile: PlayerProfile;
  onBuyItem: (item: ShopItem) => { success: boolean; message: string };
  onBankTransfer: (mode: 'deposit' | 'withdraw', amount: number) => { success: boolean; message: string };
  onChangeSkinTone: (tone: string) => void;
  onRobLocation: (loc: WorldLocation) => void;
  onClose: () => void;
}

const STYLE_TABS: { id: ShopType; label: string }[] = [
  { id: 'roupas', label: 'Roupas' },
  { id: 'acessorios', label: 'Acessórios' },
  { id: 'barbearia', label: 'Penteados' },
  { id: 'tatuagens', label: 'Tatuagens' },
];

const SKIN_TONES = [
  { label: 'Claro', hex: '#f1c29b' },
  { label: 'Dourado', hex: '#d9a077' },
  { label: 'Pardo', hex: '#b87a52' },
  { label: 'Retinto', hex: '#7c4829' },
];

export function ShopAndCustomizeModal({
  initialLocation,
  profile,
  onBuyItem,
  onBankTransfer,
  onChangeSkinTone,
  onRobLocation,
  onClose,
}: ShopAndCustomizeModalProps) {
  const isCustomMode = !initialLocation;
  const [activeStyleTab, setActiveStyleTab] = useState<ShopType>(
    initialLocation?.shopType &&
      ['roupas', 'acessorios', 'barbearia', 'tatuagens'].includes(initialLocation.shopType)
      ? initialLocation.shopType
      : 'roupas'
  );
  const [feedback, setFeedback] = useState<string | null>(null);
  const [bankAmount, setBankAmount] = useState('500');

  const currentShopType: ShopType = isCustomMode
    ? activeStyleTab
    : initialLocation?.shopType ?? 'mercadinho';

  // Vendinha do Morro também vende munição e colete (segundo ponto, na favela)
  const items =
    initialLocation?.id === 'vendinha_morro'
      ? [
          ...getShopItemsByType(currentShopType),
          ...getShopItemsByType('armas').filter((i) =>
            ['arma_municao_pistola', 'arma_municao_espingarda', 'arma_colete'].includes(i.id)
          ),
        ]
      : getShopItemsByType(currentShopType);
  const weaponIdOf = (item: ShopItem): string | null => weaponIdOfItem(item.id);

  const isEquipped = (item: ShopItem): boolean => {
    const c: CharacterCustomization = profile.customization;
    if (item.effectType === 'outfit') return c.outfit === item.styleValue;
    if (item.effectType === 'pants') return c.pants === item.styleValue;
    if (item.effectType === 'hair') return c.hairStyle === item.styleValue;
    if (item.effectType === 'accessory') return c.accessory === item.styleValue;
    if (item.effectType === 'tattoo') return c.tattoo === item.styleValue;
    return false;
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={isCustomMode ? 'Design de Personagem' : initialLocation?.name}
    >
      <div className="flex max-h-[86vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-stone-700 bg-[#10161d] text-stone-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-stone-800 px-6 py-4">
          <div className="flex items-center gap-3">
            {isCustomMode ? (
              <Palette className="h-5 w-5 text-amber-400" />
            ) : (
              <ShoppingBag className="h-5 w-5 text-amber-400" />
            )}
            <div>
              <h2 className="font-hud text-xl font-bold text-white">
                {isCustomMode ? 'Design de Personagem & Estilo' : initialLocation?.name}
              </h2>
              <p className="text-xs text-stone-400">
                {isCustomMode
                  ? 'Personalize pele, penteado, roupas, acessórios e tatuagens em tempo real.'
                  : initialLocation?.description}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="text-right">
              <div className="font-mono-num text-base font-bold text-emerald-400">
                R$ {profile.cash}
              </div>
              <div className="font-mono-num text-[11px] text-stone-400">
                Ganho: R$ {profile.totalEarned ?? 0} · Gasto: R$ {profile.totalSpent ?? 0}
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar Loja"
              className="rounded-lg border border-stone-700 bg-stone-800 p-2 text-stone-300 hover:bg-stone-700 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Style Sub-Tabs when customizing or in style shop */}
        {(isCustomMode ||
          ['roupas', 'acessorios', 'barbearia', 'tatuagens'].includes(currentShopType)) && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-800 px-6 py-3">
            <div className="flex flex-wrap gap-1.5">
              {STYLE_TABS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveStyleTab(t.id)}
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
                    currentShopType === t.id
                      ? 'bg-amber-400 text-stone-950'
                      : 'bg-stone-800 text-stone-300 hover:bg-stone-700'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs text-stone-400">Tom de Pele:</span>
              {SKIN_TONES.map((tone) => (
                <button
                  key={tone.hex}
                  type="button"
                  aria-label={`Tom de pele ${tone.label}`}
                  onClick={() => {
                    onChangeSkinTone(tone.hex);
                    setFeedback(`Tom de pele alterado para ${tone.label}.`);
                  }}
                  style={{ backgroundColor: tone.hex }}
                  className={`h-6 w-6 rounded-full border-2 ${
                    profile.customization.skinTone === tone.hex
                      ? 'border-amber-400 scale-110'
                      : 'border-stone-600'
                  }`}
                />
              ))}
            </div>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-6">
          {feedback && (
            <div className="rounded-lg border border-amber-400/40 bg-amber-400/10 px-4 py-2.5 text-sm font-medium text-amber-200">
              {feedback}
            </div>
          )}

          {/* Banco do Brasil Operations */}
          {currentShopType === 'banco' && (
            <div className="rounded-xl border border-stone-800 bg-stone-900 p-5">
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Wallet className="h-5 w-5 text-yellow-400" />
                  <h3 className="font-hud text-lg font-bold text-white">
                    Caixa Eletrônico — Banco do Brasil
                  </h3>
                </div>
                <span className="font-mono-num text-sm font-bold text-sky-400">
                  Saldo em Conta: R$ {profile.bankBalance}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <label className="sr-only" htmlFor="bank-amount-input">
                  Valor para depósito ou saque
                </label>
                <input
                  id="bank-amount-input"
                  type="number"
                  min={10}
                  step={50}
                  value={bankAmount}
                  onChange={(e) => setBankAmount(e.target.value)}
                  className="w-36 rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 font-mono-num text-sm text-white"
                />
                <button
                  type="button"
                  onClick={() => {
                    const res = onBankTransfer('deposit', Number(bankAmount) || 0);
                    setFeedback(res.message);
                  }}
                  className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-bold text-stone-950 hover:bg-emerald-400"
                >
                  Depositar na Conta
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const res = onBankTransfer('withdraw', Number(bankAmount) || 0);
                    setFeedback(res.message);
                  }}
                  className="rounded-lg bg-yellow-400 px-4 py-2 text-xs font-bold text-stone-950 hover:bg-yellow-300"
                >
                  Sacar Dinheiro
                </button>
              </div>
            </div>
          )}

          {/* Casa das Armas: resumo do que ele já tem */}
          {(currentShopType === 'armas' || initialLocation?.id === 'vendinha_morro') && (
            <div className="rounded-xl border border-lime-900/60 bg-lime-950/30 px-4 py-3 text-sm font-medium text-lime-100">
              🎒 Suas armas: {(profile.weapons ?? ['pistola']).join(' · ')} — munição reserva:{' '}
              {profile.ammo} — colete: {Math.round(profile.armor)}%
            </div>
          )}

          {/* Catalog Items */}
          {items.length > 0 && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {items.map((item) => {
                const wid = weaponIdOf(item);
                const owned =
                  profile.ownedItems.includes(item.id) ||
                  (wid !== null && (profile.weapons ?? ['pistola']).includes(wid));
                const equipped =
                  isEquipped(item) || (wid !== null && profile.currentWeapon === wid);
                return (
                  <div
                    key={item.id}
                    className={`flex flex-col justify-between rounded-xl border p-4 ${
                      equipped
                        ? 'border-amber-400 bg-amber-400/10'
                        : 'border-stone-800 bg-stone-900'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-semibold text-white">{item.name}</h3>
                        <span className="font-mono-num text-xs font-bold text-emerald-400">
                          {equipped ? 'EQUIPADA' : owned && wid ? 'JÁ TEM' : owned ? 'ADQUIRIDO' : item.price === 0 ? 'GRÁTIS' : `R$ ${item.price}`}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-stone-400">{item.description}</p>
                    </div>
                    <button
                      type="button"
                      disabled={equipped}
                      onClick={() => {
                        const res = onBuyItem(item);
                        setFeedback(res.message);
                      }}
                      className={`mt-4 w-full rounded-lg py-3 text-sm font-bold transition-colors ${
                        equipped
                          ? 'bg-stone-800 text-amber-400 cursor-default'
                          : 'bg-amber-400 text-stone-950 hover:bg-amber-300'
                      }`}
                    >
                      {equipped
                        ? wid
                          ? '✅ Equipada'
                          : 'Equipado'
                        : owned && wid
                          ? 'Equipar Agora'
                          : owned
                            ? 'Equipar Agora'
                            : `Comprar — R$ ${item.price}`}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* Robbery Action inside Robbable Venues */}
          {initialLocation?.robbable && (
            <div className="flex items-center justify-between rounded-xl border border-red-900/60 bg-red-950/30 p-4">
              <div className="flex items-center gap-3">
                <ShieldAlert className="h-5 w-5 text-red-400" />
                <div>
                  <h4 className="text-sm font-bold text-red-200">
                    Assaltar {initialLocation.shortName}
                  </h4>
                  <p className="text-xs text-red-300/80">
                    Recompensa: R$ {initialLocation.robPayoutMin}–{initialLocation.robPayoutMax} · Gera {initialLocation.robStars}★ de Procurado
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  onRobLocation(initialLocation);
                  onClose();
                }}
                className="rounded-lg bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-500 whitespace-nowrap"
              >
                Iniciar Assalto
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
