interface MarrakechActivityLogProps {
  logs: string[];
}

export function MarrakechActivityLog({ logs }: MarrakechActivityLogProps) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-3.5 space-y-2">
      <h2 className="text-xs font-bold uppercase tracking-wide text-[#183B56]">
        Log Aktivitas
      </h2>
      <div className="max-h-52 overflow-y-auto space-y-1 text-[11px] text-slate-600">
        {logs.length === 0 ? (
          <p className="text-slate-400">Belum ada aktivitas.</p>
        ) : (
          [...logs].reverse().map((line, idx) => {
            const isBankrupt = line.includes('BANGKRUT');
            const isRent = line.includes('bayar sewa');
            return (
              <p
                key={idx}
                className={[
                  'leading-snug rounded px-1.5 py-1 border-b border-slate-100 last:border-0',
                  idx === 0 ? 'font-semibold' : '',
                  isBankrupt
                    ? 'bg-red-50 text-red-800 border border-red-200'
                    : isRent
                      ? 'bg-amber-50 text-amber-900 border border-amber-200'
                      : 'text-slate-600',
                ].join(' ')}
              >
                {line}
              </p>
            );
          })
        )}
      </div>
    </div>
  );
}
