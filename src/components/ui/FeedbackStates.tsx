import type { ReactNode } from 'react';

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-12 px-6 border border-dashed border-[#342A4D] rounded-2xl bg-[#171226]/45">
      <div className="mb-3 text-[#9A60EC]/85">{icon}</div>
      <h3 className="text-base font-semibold text-[#F5F1FC]">{title}</h3>
      <p className="mt-1.5 max-w-sm text-sm text-[#B9B1C9] leading-relaxed">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function WorkspaceSkeleton() {
  return (
    <div className="min-h-screen bg-[#0E0A1D] p-6 md:p-10">
      <div className="max-w-7xl mx-auto space-y-6 animate-pulse">
        <div className="h-12 w-56 rounded-xl bg-[#211A35]" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-2xl bg-[#171226] border border-[#342A4D]" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 h-80 rounded-2xl bg-[#171226] border border-[#342A4D]" />
          <div className="h-80 rounded-2xl bg-[#171226] border border-[#342A4D]" />
        </div>
      </div>
    </div>
  );
}
