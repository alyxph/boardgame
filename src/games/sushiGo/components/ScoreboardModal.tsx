import type { SushiSanitizedState } from '../types';

interface ScoreboardModalProps {
  state: SushiSanitizedState;
  isHost: boolean;
  onNext: () => void;
}

export function ScoreboardModal({ state, isHost, onNext }: ScoreboardModalProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3" role="dialog" aria-modal="true" aria-labelledby="score-title">
      <div className="max-h-[92vh] w-full max-w-4xl overflow-auto rounded-2xl bg-white shadow-2xl">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 id="score-title" className="text-xl font-extrabold text-[#183B56]">Ringkasan Skor Ronde {state.round}</h2>
          <p className="text-sm text-slate-500">Pudding tetap tersimpan sampai akhir ronde ketiga.</p>
        </div>
        <div className="overflow-x-auto p-4">
          <table className="w-full min-w-[720px] border-separate border-spacing-0 text-sm">
            <thead><tr className="text-left text-xs uppercase tracking-wide text-slate-500"><th className="border-b p-2">Pemain</th><th className="border-b p-2">Maki</th><th className="border-b p-2">Tempura</th><th className="border-b p-2">Sashimi</th><th className="border-b p-2">Dumpling</th><th className="border-b p-2">Nigiri/Wasabi</th><th className="border-b p-2">Pudding</th><th className="border-b p-2">Ronde</th><th className="border-b p-2">Total</th></tr></thead>
            <tbody>{state.players.map((player) => {
              const score = player.roundScores[player.roundScores.length - 1];
              return <tr key={player.id} className={player.id === state.myPlayerId ? 'bg-blue-50' : ''}><td className="border-b p-2 font-bold text-[#183B56]">{player.name}</td><td className="border-b p-2">{score?.maki ?? 0}</td><td className="border-b p-2">{score?.tempura ?? 0}</td><td className="border-b p-2">{score?.sashimi ?? 0}</td><td className="border-b p-2">{score?.dumpling ?? 0}</td><td className="border-b p-2">{score?.nigiriWasabi ?? 0}</td><td className="border-b p-2">{score?.pudding ?? 0}</td><td className="border-b p-2 font-bold">{score?.total ?? 0}</td><td className="border-b p-2 font-extrabold text-[#183B56]">{player.totalScore}</td></tr>;
            })}</tbody>
          </table>
        </div>
        <div className="flex justify-end border-t border-slate-200 p-4">
          {isHost ? <button type="button" onClick={onNext} className="rounded-xl bg-[#183B56] px-5 py-2.5 text-sm font-bold text-white">{state.round === 3 ? 'Lihat Pemenang' : `Mulai Ronde ${state.round + 1}`}</button> : <p className="text-sm font-semibold text-slate-500">Menunggu Host melanjutkan...</p>}
        </div>
      </div>
    </div>
  );
}
