import { useLayoutEffect, useRef } from 'react';
import { UnoCardView } from './UnoCardView';
import type { UnoCard } from '../types';

export interface UnoFlyingCard {
  id: string;
  kind: 'play' | 'draw';
  card?: UnoCard;
  faceDown?: boolean;
  flipRevealCard?: UnoCard;
  size: 'sm' | 'md' | 'lg';
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  arcLift: number;
  curveX: number;
  fromScale: number;
  toScale: number;
  fromRot: number;
  toRot: number;
  flipIn?: boolean;
  durationMs: number;
  delayMs: number;
}

const SHADOW_SIZE_CLASS: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'w-14 h-20 rounded-lg',
  md: 'w-[5rem] h-[7.2rem] sm:w-[5.75rem] sm:h-[8.3rem] rounded-xl',
  lg: 'w-28 h-40 sm:w-32 sm:h-44 rounded-2xl',
};

const CURVE_STEPS = 18;
const REVEAL_CURVE_STEPS = 24;

interface FlyingCardItemProps {
  flight: UnoFlyingCard;
  onComplete: (flightId: string) => void;
}

function FlyingCardItem({ flight, onComplete }: FlyingCardItemProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const shadowRef = useRef<HTMLDivElement | null>(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useLayoutEffect(() => {
    const cardEl = cardRef.current;
    const shadowEl = shadowRef.current;
    if (!cardEl) return;

    let finished = false;
    const triggerDone = () => {
      if (finished) return;
      finished = true;
      onCompleteRef.current(flight.id);
    };

    const cardFrames: Keyframe[] = [];
    const shadowFrames: Keyframe[] = [];

    if (flight.flipRevealCard) {
      // 2-fase menyambung: (1) meluncur tertutup ke pinggir kanan tangan, (2) berbalik 3D 180° menampilkan sisi depan kartu
      const slidePortion = 0.56;
      for (let i = 0; i <= REVEAL_CURVE_STEPS; i++) {
        const t = i / REVEAL_CURVE_STEPS;
        let x: number;
        let y: number;
        let scale: number;
        let rotZ: number;
        let rotX: number;
        let rotY: number;
        let liftFactor: number;

        if (t <= slidePortion) {
          const p = t / slidePortion;
          const e = 1 - Math.pow(1 - p, 2.5);
          const arc = Math.sin(e * Math.PI);
          x = flight.fromX + (flight.toX - flight.fromX) * e + flight.curveX * arc;
          y = flight.fromY + (flight.toY - flight.fromY) * e - flight.arcLift * arc;
          scale = flight.fromScale + (flight.toScale - flight.fromScale) * e + 0.1 * arc;
          rotZ = flight.fromRot + (flight.toRot - flight.fromRot) * e;
          rotX = 18 * arc;
          rotY = 0;
          liftFactor = arc;
        } else {
          const fp = (t - slidePortion) / (1 - slidePortion);
          const fe = fp < 0.5 ? 2 * fp * fp : 1 - Math.pow(-2 * fp + 2, 2) / 2;
          const flipArc = Math.sin(fe * Math.PI);
          x = flight.toX;
          y = flight.toY - 14 * flipArc;
          scale = flight.toScale + 0.1 * flipArc;
          rotZ = flight.toRot;
          rotX = 8 * flipArc;
          rotY = fe * 180;
          liftFactor = flipArc * 0.75;
        }

        const opacity = t === 0 && flight.delayMs > 0 ? 0 : Math.min(1, t * 8 + 0.4);
        cardFrames.push({
          opacity,
          transform: `translate3d(calc(${x}px - 50%), calc(${y}px - 50%), 0) rotate(${rotZ}deg) perspective(900px) rotateX(${rotX}deg) rotateY(${rotY}deg) scale(${scale})`,
        });

        const shX = x + 10 * liftFactor;
        const shY = y + 16 * liftFactor;
        const shScale = scale * (0.92 + 0.12 * liftFactor);
        shadowFrames.push({
          opacity: t === 0 && flight.delayMs > 0 ? 0 : 0.18 + 0.24 * liftFactor,
          transform: `translate3d(calc(${shX}px - 50%), calc(${shY}px - 50%), 0) rotate(${rotZ}deg) scale(${shScale})`,
        });
      }
    } else {
      for (let i = 0; i <= CURVE_STEPS; i++) {
        const t = i / CURVE_STEPS;
        const e = 1 - Math.pow(1 - t, 2.75);
        const arc = Math.sin(e * Math.PI);

        const x = flight.fromX + (flight.toX - flight.fromX) * e + flight.curveX * arc;
        const y = flight.fromY + (flight.toY - flight.fromY) * e - flight.arcLift * arc;
        const scale =
          flight.fromScale + (flight.toScale - flight.fromScale) * e + 0.13 * arc;
        const rotZ = flight.fromRot + (flight.toRot - flight.fromRot) * e;
        const rotX = (flight.kind === 'play' ? 24 : 15) * arc;
        const rotY = flight.flipIn
          ? (1 - Math.min(1, e * 1.85)) * 78
          : (flight.curveX >= 0 ? -10 : 10) * arc;
        const opacity = t === 0 && flight.delayMs > 0 ? 0 : Math.min(1, t * 7 + 0.35);

        cardFrames.push({
          opacity,
          transform: `translate3d(calc(${x}px - 50%), calc(${y}px - 50%), 0) perspective(900px) rotateX(${rotX}deg) rotateY(${rotY}deg) rotate(${rotZ}deg) scale(${scale})`,
        });

        const shX = x + 12 * arc;
        const shY = y + 18 * arc;
        const shScale = scale * (0.92 + 0.14 * arc);
        shadowFrames.push({
          opacity: t === 0 && flight.delayMs > 0 ? 0 : 0.18 + 0.24 * arc,
          transform: `translate3d(calc(${shX}px - 50%), calc(${shY}px - 50%), 0) rotate(${rotZ}deg) scale(${shScale})`,
        });
      }
    }

    const timing: KeyframeAnimationOptions = {
      duration: flight.durationMs,
      delay: flight.delayMs,
      easing: 'linear',
      fill: 'both',
    };

    const cardAnim =
      typeof cardEl.animate === 'function' ? cardEl.animate(cardFrames, timing) : null;
    const shadowAnim =
      shadowEl && typeof shadowEl.animate === 'function'
        ? shadowEl.animate(shadowFrames, timing)
        : null;

    if (cardAnim) {
      cardAnim.onfinish = triggerDone;
    }

    const safetyTimer = setTimeout(triggerDone, flight.delayMs + flight.durationMs + 140);

    return () => {
      clearTimeout(safetyTimer);
      cardAnim?.cancel();
      shadowAnim?.cancel();
    };
  }, [flight]);

  return (
    <>
      <div
        ref={shadowRef}
        style={{ willChange: 'transform, opacity' }}
        className={`fixed top-0 left-0 bg-slate-950/60 blur-md ${SHADOW_SIZE_CLASS[flight.size]}`}
      />
      <div
        ref={cardRef}
        style={{ willChange: 'transform, opacity', transformStyle: 'preserve-3d' }}
        className="fixed top-0 left-0"
      >
        {flight.flipRevealCard ? (
          <div className="relative" style={{ transformStyle: 'preserve-3d' }}>
            <div style={{ backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden' }}>
              <UnoCardView faceDown size={flight.size} className="shadow-2xl" />
            </div>
            <div
              className="absolute inset-0"
              style={{
                transform: 'rotateY(180deg)',
                backfaceVisibility: 'hidden',
                WebkitBackfaceVisibility: 'hidden',
              }}
            >
              <UnoCardView
                card={flight.flipRevealCard}
                size={flight.size}
                className="shadow-2xl"
              />
            </div>
          </div>
        ) : (
          <UnoCardView
            card={flight.card}
            faceDown={flight.faceDown}
            size={flight.size}
            className="shadow-2xl"
          />
        )}
      </div>
    </>
  );
}

export function UnoFlightOverlay({
  flights,
  onFlightComplete,
}: {
  flights: UnoFlyingCard[];
  onFlightComplete: (flightId: string) => void;
}) {
  if (flights.length === 0) return null;

  return (
    <div
      className="pointer-events-none fixed inset-0 z-40 overflow-hidden"
      aria-hidden="true"
    >
      {flights.map((f) => (
        <FlyingCardItem key={f.id} flight={f} onComplete={onFlightComplete} />
      ))}
    </div>
  );
}
