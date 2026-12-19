import React from "react";

interface IPhaseProgress {
  label: string;
  percentage: number;
  strokeClass: string;
  bgClass: string;
}

function ProgressRing({ label, percentage, strokeClass, bgClass }: IPhaseProgress) {
  const radius = 54;
  const strokeWidth = 10;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (percentage / 100) * circumference;

  return (
    <div className="flex flex-col items-center gap-3 group">
      <div
        className={`relative w-36 h-36 rounded-full ${bgClass} p-1.5 transition-transform duration-300 ease-md group-hover:scale-105`}
      >
        <svg
          className="w-full h-full -rotate-90"
          viewBox="0 0 128 128"
          aria-label={`${label}: ${Math.round(percentage)}%`}
          role="img"
        >
          <circle
            cx="64"
            cy="64"
            r={radius}
            fill="none"
            stroke="currentColor"
            className="text-md-outline-variant/40"
            strokeWidth={strokeWidth}
          />
          <circle
            cx="64"
            cy="64"
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            className={`progress-ring-circle ${strokeClass}`}
            style={{
              "--ring-offset": offset,
              "--ring-circumference": circumference,
            } as React.CSSProperties}
          />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="text-2xl font-medium tabular-nums text-md-on-surface">
            {Math.round(percentage)}%
          </span>
        </div>
      </div>
      <span className="text-sm font-medium text-md-on-surface-variant text-center">
        {label}
      </span>
    </div>
  );
}

interface IProgress3DProps {
  stats?: {
    topicSelection: number;
    research: number;
    implementation: number;
    testing: number;
  };
}

export default function Progress3D({ stats }: IProgress3DProps) {
  const defaultStats = {
    topicSelection: 0,
    research: 0,
    implementation: 0,
    testing: 0,
    ...stats,
  };

  const phases: IPhaseProgress[] = [
    {
      label: "Topic Selection",
      percentage: defaultStats.topicSelection,
      strokeClass: "text-md-primary",
      bgClass: "bg-md-primary-container/40",
    },
    {
      label: "Research",
      percentage: defaultStats.research,
      strokeClass: "text-md-tertiary",
      bgClass: "bg-md-tertiary-container/40",
    },
    {
      label: "Implementation",
      percentage: defaultStats.implementation,
      strokeClass: "text-md-primary/80",
      bgClass: "bg-md-secondary-container/50",
    },
    {
      label: "Testing",
      percentage: defaultStats.testing,
      strokeClass: "text-md-tertiary/80",
      bgClass: "bg-md-surface-container",
    },
  ];

  return (
    <div className="w-full rounded-3xl overflow-hidden bg-md-surface-container-low shadow-inner relative p-6">
      <div className="mb-6">
        <h3 className="text-xl font-medium tracking-[-0.01em] text-md-on-surface">
          Project Progress Overview
        </h3>
        <p className="text-sm text-md-on-surface-variant mt-1">
          Current completion status across all active projects.
        </p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-6 md:gap-8 justify-items-center py-2">
        {phases.map((phase) => (
          <ProgressRing key={phase.label} {...phase} />
        ))}
      </div>
    </div>
  );
}
