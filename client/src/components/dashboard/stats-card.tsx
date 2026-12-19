import { ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

type StatsCardProps = {
  title: string;
  value: string | number;
  icon: ReactNode;
  iconBgColor: string;
  borderColor: string;
  accent?: boolean;
  change?: {
    value: string;
    label: string;
    positive?: boolean;
  };
  onClick?: () => void;
};

export default function StatsCard({
  title,
  value,
  icon,
  iconBgColor: _iconBgColor,
  borderColor,
  accent = false,
  change,
  onClick,
}: StatsCardProps) {
  const getIndicatorDotClass = (color: string) => {
    switch (color) {
      case "primary":
        return "bg-md-primary";
      case "secondary":
        return "bg-md-tertiary";
      case "accent":
        return "bg-md-primary/70";
      case "destructive":
        return "bg-md-error";
      default:
        return "bg-md-primary";
    }
  };

  const getIconContainerClass = (color: string) => {
    switch (color) {
      case "primary":
        return "bg-md-primary-container text-md-on-primary-container [&_svg]:text-md-on-primary-container";
      case "secondary":
        return "bg-md-tertiary-container text-md-on-tertiary-container [&_svg]:text-md-on-tertiary-container";
      case "accent":
        return "bg-md-secondary-container text-md-on-secondary-container [&_svg]:text-md-on-secondary-container";
      case "destructive":
        return "bg-md-error-container text-md-on-error-container [&_svg]:text-md-on-error-container";
      default:
        return "bg-md-primary-container text-md-on-primary-container [&_svg]:text-md-on-primary-container";
    }
  };

  const getGlowClass = (color: string) => {
    switch (color) {
      case "secondary":
        return "bg-md-tertiary";
      case "destructive":
        return "bg-md-error";
      default:
        return "bg-md-primary";
    }
  };

  return (
    <Card
      className={cn(
        "group relative p-6 rounded-3xl border-0 overflow-hidden transition-all duration-300 ease-md",
        "hover:scale-[1.02] hover:shadow-md shadow-sm",
        accent
          ? "bg-md-primary text-md-on-primary"
          : "bg-md-surface-container text-md-on-surface",
        onClick &&
          "cursor-pointer active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-md-primary focus-visible:ring-offset-2 focus-visible:ring-offset-md-surface"
      )}
      onClick={onClick}
    >
      {/* Subtle progressive glow revealed on hover */}
      <div
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute -top-8 -right-8 h-28 w-28 rounded-full blur-2xl opacity-0 transition-opacity duration-300 ease-md group-hover:opacity-25",
          accent ? "bg-white" : getGlowClass(borderColor)
        )}
      />

      <div className="relative z-10 flex justify-between items-start gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={cn(
                "w-2 h-2 rounded-full shrink-0",
                accent ? "bg-md-on-primary" : getIndicatorDotClass(borderColor)
              )}
              aria-hidden="true"
            />
            <p
              className={cn(
                "text-xs font-medium uppercase tracking-[0.04em] truncate",
                accent ? "text-md-on-primary/85" : "text-md-on-surface-variant"
              )}
            >
              {title}
            </p>
          </div>
          <h3
            className={cn(
              "text-3xl font-medium tracking-[-0.01em] tabular-nums mt-3 leading-none",
              accent ? "text-md-on-primary" : "text-md-on-surface"
            )}
          >
            {value}
          </h3>
        </div>
        <div
          className={cn(
            "w-12 h-12 shrink-0 rounded-2xl border-0 flex items-center justify-center",
            "transition-transform duration-300 ease-md group-hover:scale-105",
            accent
              ? "bg-white/15 backdrop-blur-sm border border-white/20 text-md-on-primary [&_svg]:!text-md-on-primary"
              : getIconContainerClass(borderColor)
          )}
        >
          {icon}
        </div>
      </div>

      {change && (
        <div className="relative z-10 mt-4">
          <span
            className={cn(
              "text-xs font-normal",
              accent ? "text-md-on-primary/80" : "text-md-on-surface-variant"
            )}
          >
            <span
              className={cn(
                "font-medium",
                accent
                  ? "text-md-on-primary"
                  : change.positive
                    ? "text-md-primary"
                    : "text-md-on-surface"
              )}
            >
              {change.value}
            </span>{" "}
            {change.label}
          </span>
        </div>
      )}
    </Card>
  );
}
