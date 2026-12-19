import { ReactNode } from "react";
import { cn } from "@/lib/utils";

type ActivityItemProps = {
  icon: ReactNode;
  iconBgColor: string;
  message: string;
  timestamp: string;
};

export default function ActivityItem({
  icon,
  iconBgColor,
  message,
  timestamp,
}: ActivityItemProps) {
  return (
    <div className="flex items-start space-x-3 pb-4 border-b border-md-outline-variant/40 last:border-0 last:pb-0 transition-transform duration-300 ease-md hover:translate-x-0.5">
      <div className={cn("p-2.5 rounded-full shrink-0", iconBgColor)}>
        {icon}
      </div>
      <div className="min-w-0">
        <p className="text-sm font-normal text-md-on-surface leading-snug">{message}</p>
        <p className="text-xs text-md-on-surface-variant mt-1">{timestamp}</p>
      </div>
    </div>
  );
}
