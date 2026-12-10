import { useLayoutEffect, useRef, type ReactNode } from 'react';

export interface DrawFlipFlight {
  id: string;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  arcLift?: number;
  curveX?: number;
  fromScale?: number;
  toScale?: number;
  fromRot?: number;
  toRot?: number;
  durationMs?: number;
  delayMs?: number;
  shadowClassName: string;
  backFace: ReactNode;
  frontFace: ReactNode;
}

const REVEAL_CURVE_STEPS = 24;

interface DrawFlipItemProps {
  flight: DrawFlipFlight;
  onComplete: (flightId: string) => void;
}

function DrawFlipItem({ flight, onComplete }: DrawFlipItemProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const shadowRef = useRef<HTMLDivElement | null>(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useLayoutEffect(() => {
    const cardEl = cardRef.current;
    const shadowEl = shadowRef.current;
    if (!cardEl) return;

    const arcLift = flight.arcLift ?? 38;
    const curveX = flight.curveX ?? 24;
    const fromScale = flight.fromScale ?? 0.9;
    const toScale = flight.toScale ?? 1;
    const fromRot = flight.fromRot ?? -6;
    const toRot = flight.toRot ?? 0;
    const durationMs = flight.durationMs ?? 600;
    const delayMs = flight.delayMs ?? 0;

    let finished = false;
    const triggerDone = () => {
      if (finished) return;
      finished = true;
      onCompleteRef.current(flight.id);
    };

    const cardFrames: Keyframe[] = [];
    const shadowFrames: Keyframe[] = [];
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
        x = flight.fromX + (flight.toX - flight.fromX) * e + curveX * arc;
        y = flight.fromY + (flight.toY - flight.fromY) * e - arcLift * arc;
        scale = fromScale + (toScale - fromScale) * e + 0.1 * arc;
        rotZ = fromRot + (toRot - fromRot) * e;
        rotX = 18 * arc;
        rotY = 0;
        liftFactor = arc;
      } else {
        const fp = (t - slidePortion) / (1 - slidePortion);
        const fe = fp < 0.5 ? 2 * fp * fp : 1 - Math.pow(-2 * fp + 2, 2) / 2;
        const flipArc = Math.sin(fe * Math.PI);
        x = flight.toX;
        y = flight.toY - 14 * flipArc;
        scale = toScale + 0.1 * flipArc;
        rotZ = toRot;
        rotX = 8 * flipArc;
        rotY = fe * 180;
        liftFactor = flipArc * 0.75;
      }

      const opacity = t === 0 && delayMs > 0 ? 0 : Math.min(1, t * 8 + 0.4);
      cardFrames.push({
        opacity,
        transform: `translate3d(calc(${x}px - 50%), calc(${y}px - 50%), 0) perspective(900px) rotateX(${rotX}deg) rotateY(${rotY}deg) rotate(${rotZ}deg) scale(${scale})`,
      });

      const shX = x + 10 * liftFactor;
      const shY = y + 16 * liftFactor;
      const shScale = scale * (0.92 + 0.12 * liftFactor);
      shadowFrames.push({
        opacity: t === 0 && delayMs > 0 ? 0 : 0.18 + 0.24 * liftFactor,
        transform: `translate3d(calc(${shX}px - 50%), calc(${shY}px - 50%), 0) rotate(${rotZ}deg) scale(${shScale})`,
      });
    }

    const timing: KeyframeAnimationOptions = {
      duration: durationMs,
      delay: delayMs,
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

    const safetyTimer = setTimeout(triggerDone, delayMs + durationMs + 140);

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
        className={`fixed top-0 left-0 bg-slate-950/55 blur-md ${flight.shadowClassName}`}
      />
      <div
        ref={cardRef}
        style={{ willChange: 'transform, opacity', transformStyle: 'preserve-3d' }}
        className="fixed top-0 left-0"
      >
        <div className="relative" style={{ transformStyle: 'preserve-3d' }}>
          <div style={{ backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden' }}>
            {flight.backFace}
          </div>
          <div
            className="absolute inset-0"
            style={{
              transform: 'rotateY(180deg)',
              backfaceVisibility: 'hidden',
              WebkitBackfaceVisibility: 'hidden',
            }}
          >
            {flight.frontFace}
          </div>
        </div>
      </div>
    </>
  );
}

/**
 * Overlay animasi 2-fase bersama: kartu/ubin tertutup meluncur dari tengah meja
 * ke slot pinggir tangan lalu berbalik 3D 180° membuka wajah aslinya.
 */
export function DrawFlipOverlay({
  flights,
  onComplete,
}: {
  flights: DrawFlipFlight[];
  onComplete: (flightId: string) => void;
}) {
  if (flights.length === 0) return null;

  return (
    <div
      className="pointer-events-none fixed inset-0 z-40 overflow-hidden"
      aria-hidden="true"
    >
      {flights.map((f) => (
        <DrawFlipItem key={f.id} flight={f} onComplete={onComplete} />
      ))}
    </div>
  );
}
