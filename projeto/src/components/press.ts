import type { PointerEvent as ReactPointerEvent, MouseEvent as ReactMouseEvent } from 'react';

/**
 * Multitoque: botão de jogo dispara no TOQUE (pointerdown), não só ao soltar
 * (click). Assim, segurando o analógico com um dedo, o outro dedo aperta
 * qualquer botão e ele responde na hora. O click seguinte do mesmo toque é
 * ignorado (sem disparo duplo); click de teclado (Enter/Espaço) continua.
 */
export function press(handler: (el: HTMLElement) => void) {
  return {
    onPointerDown: (e: ReactPointerEvent<HTMLElement>) => {
      e.preventDefault();
      e.currentTarget.dataset.pressAt = String(Date.now());
      handler(e.currentTarget);
    },
    onClick: (e: ReactMouseEvent<HTMLElement>) => {
      const at = Number(e.currentTarget.dataset.pressAt ?? 0);
      if (Date.now() - at < 700) return; // já disparou no pointerdown
      handler(e.currentTarget);
    },
  };
}
