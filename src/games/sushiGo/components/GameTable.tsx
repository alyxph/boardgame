import { HandCards } from './HandCards';
import { CardItem } from './CardItem';
import { GameHeader } from '../../../components/GameHeader';
import type { ConnectionStatus } from '../../../types/game';
import type { SushiSanitizedState } from '../types';

interface GameTableProps {
  state: SushiSanitizedState;
  connectionStatus: ConnectionStatus;
  selectedIds: string[];
  chopsticksMode: boolean;
  onToggleCard: (id: string) => void;
  onToggleChopsticks: () => void;
  onConfirm: () => void;
  onLeave: () => void;
}

export function GameTable(props: GameTableProps) {
  const me = props.state.players.find((player) => player.id === props.state.myPlayerId)!;
  const opponents = props.state.players.filter((player) => player.id !== props.state.myPlayerId);
  const canUseChopsticks = me.tableau.some((card) => card.type === 'chopsticks') && props.state.myHand.length >= 2;
  const locked = me.hasPicked || props.state.phase !== 'picking';
  return (
    <div className="game-table flex min-h-dvh flex-col" data-game="sushigo">
      <GameHeader title="Sushi Go!" sound={false} connection={props.connectionStatus} onLeave={props.onLeave}
        details={`Ronde ${props.state.round}/3 · Giliran ${props.state.turn} · Dek ${props.state.deckRemaining}`} />
      <main className="mx-auto w-full max-w-6xl flex-1 space-y-4 p-3 sm:p-5">
        <section><h2 className="mb-2 text-sm font-bold">Meja Anda</h2><PlayerArea player={me} isMe reveal={props.state.phase === 'revealing'} /></section>
        <section><h2 className="mb-2 text-sm font-bold">Meja Lawan</h2><div className="grid gap-3 md:grid-cols-2">{opponents.map((player) => <PlayerArea key={player.id} player={player} reveal={props.state.phase === 'revealing'} />)}</div></section>
      </main>
      <HandCards cards={props.state.myHand} selectedIds={props.selectedIds} chopsticksMode={props.chopsticksMode} canUseChopsticks={canUseChopsticks} locked={locked} onToggleCard={props.onToggleCard} onToggleChopsticks={props.onToggleChopsticks} onConfirm={props.onConfirm} />
    </div>
  );
}

function PlayerArea({ player, isMe = false, reveal }: { player: SushiSanitizedState['players'][number]; isMe?: boolean; reveal: boolean }) {
  const puddings = player.tableau.filter((card) => card.type === 'pudding').length;
  return <article className={`rounded-xl border bg-white p-3 ${isMe ? 'border-blue-300' : 'border-slate-200'}`}><div className="mb-2 flex flex-wrap items-center justify-between gap-2"><div><h3 className="text-sm font-extrabold text-[#183B56]">{player.name}{isMe ? ' (Anda)' : ''}</h3><p className="text-xs text-slate-500">{player.totalScore} poin · {puddings} Pudding · {player.handCount} kartu</p></div><span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${player.hasPicked ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>{player.hasPicked ? 'Siap' : 'Memilih...'}</span></div>{reveal && player.recentReveal.length > 0 && <div className="mb-2 rounded-lg bg-blue-50 p-2"><p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-blue-800">Baru dibuka</p><div className="flex gap-2 overflow-x-auto">{player.recentReveal.map((card) => <CardItem key={card.id} card={card} compact />)}</div></div>}<div className="no-scrollbar flex min-h-[118px] gap-2 overflow-x-auto">{player.tableau.length ? player.tableau.map((card) => <CardItem key={card.id} card={card} compact />) : <p className="self-center text-xs text-slate-400">Belum ada kartu di meja.</p>}</div></article>;
}
