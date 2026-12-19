import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const badgeVariants = cva(
  "inline-flex items-center rounded-full border-0 px-3 py-1 text-xs font-medium tracking-[0.01em] transition-all duration-300 ease-md focus:outline-none focus:ring-2 focus:ring-md-primary focus:ring-offset-2 focus:ring-offset-md-surface",
  {
    variants: {
      variant: {
        default:
          "bg-md-primary-container text-md-on-primary-container",
        secondary:
          "bg-md-secondary-container text-md-on-secondary-container",
        accent:
          "bg-md-primary text-md-on-primary",
        teal:
          "bg-md-tertiary-container text-md-on-tertiary-container",
        destructive:
          "bg-md-error-container text-md-on-error-container",
        outline:
          "border border-md-outline/60 bg-transparent text-md-on-surface-variant",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <div className={cn(badgeVariants({ variant }), className)} {...props} />
  )
}

export { Badge, badgeVariants }
