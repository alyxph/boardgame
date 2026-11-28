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
          [...logs].reverse().map((line, idx) => (
            <p
              key={idx}
              className="leading-snug border-b border-slate-100 pb-1 last:border-0"
            >
              {line}
            </p>
          ))
        )}
      </div>
    </div>
  );
}
