import { Briefcase, MapPin, X } from 'lucide-react';
import { press } from './press';
import { JOB_DEFS } from '../game/jobs';
import { JobId, JobProgress } from '../game/types';
import { WORLD_LOCATIONS } from '../game/worldData';

interface JobsPanelProps {
  activeJobId: JobId | null;
  jobProgress: Record<string, JobProgress>;
  onStartJob: (id: JobId) => void;
  onQuitJob: () => void;
  onClose: () => void;
}

export function JobsPanel({
  activeJobId,
  jobProgress,
  onStartJob,
  onQuitJob,
  onClose,
}: JobsPanelProps) {
  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-3"
      role="dialog"
      aria-modal="true"
      aria-label="Trabalhos do Brasil"
      data-testid="jobs-panel"
    >
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-stone-700 bg-[#10161d] text-stone-100 shadow-2xl">
        <div className="flex items-center justify-between border-b border-stone-800 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Briefcase className="h-5 w-5 text-emerald-400" />
            <div>
              <h2 className="font-hud text-lg font-bold tracking-wide text-white sm:text-xl">
                Trabalhos do Brasil
              </h2>
              <p className="text-[11px] text-stone-400">
                Escolha uma profissão, vista o uniforme e atenda os chamados. Nível e XP ficam salvos.
              </p>
            </div>
          </div>
          <button
            type="button"
            {...press(onClose)}
            aria-label="Fechar trabalhos"
            data-testid="jobs-close-btn"
            className="rounded-lg border border-stone-700 bg-stone-900 p-2 text-stone-200 hover:bg-stone-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid flex-1 grid-cols-1 gap-2 overflow-y-auto p-3 sm:grid-cols-2 sm:p-4">
          {JOB_DEFS.map((job) => {
            const prog = jobProgress[job.id];
            const level = prog?.level ?? 1;
            const xpInLevel = (prog?.xp ?? 0) % 100;
            const isActive = activeJobId === job.id;
            const base = WORLD_LOCATIONS.find((l) => l.id === job.baseLocationId);
            return (
              <div
                key={job.id}
                className={`rounded-lg border p-3 ${
                  isActive
                    ? 'border-emerald-400 bg-emerald-950/50'
                    : 'border-stone-800 bg-stone-900/70'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-2xl" aria-hidden>
                      {job.icon}
                    </span>
                    <div>
                      <p className="text-sm font-bold text-white">{job.name}</p>
                      <p className="flex items-center gap-1 text-[11px] text-stone-400">
                        <MapPin className="h-3 w-3" />
                        {base?.shortName ?? ''} · R$ {job.payBase}/chamado
                      </p>
                    </div>
                  </div>
                  <span className="rounded bg-stone-800 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                    Nv {level}
                  </span>
                </div>
                <p className="mt-1.5 text-[12px] leading-snug text-stone-300">
                  {job.description}
                </p>
                <div className="mt-2 flex items-center gap-2">
                  <div className="h-1.5 flex-1 overflow-hidden rounded bg-stone-800">
                    <div
                      className="h-full bg-emerald-400"
                      style={{ width: `${xpInLevel}%` }}
                    />
                  </div>
                  <span className="text-[10px] text-stone-400">
                    {prog?.xp ?? 0} XP · {prog?.done ?? 0} chamados
                  </span>
                </div>
                {isActive ? (
                  <button
                    type="button"
                    data-testid={`job-quit-${job.id}`}
                    {...press(onQuitJob)}
                    className="mt-2.5 w-full rounded-lg border border-red-500 bg-red-950/80 py-2 text-xs font-bold text-red-200 hover:bg-red-600 hover:text-white"
                  >
                    Sair do trabalho
                  </button>
                ) : (
                  <button
                    type="button"
                    data-testid={`job-start-${job.id}`}
                    {...press(() => onStartJob(job.id))}
                    className="mt-2.5 w-full rounded-lg bg-emerald-500 py-2 text-xs font-bold text-stone-950 hover:bg-emerald-400"
                  >
                    Começar a trabalhar
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
