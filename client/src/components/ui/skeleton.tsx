import { cn } from "@/lib/utils"

function Skeleton({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("animate-pulse rounded-2xl bg-md-surface-container-highest/70", className)}
      {...props}
    />
  )
}

export { Skeleton }
