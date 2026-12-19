import * as React from "react"

import { cn } from "@/lib/utils"

export interface InputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {}

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn(
          "flex h-12 w-full rounded-full border-0 ring-1 ring-inset ring-md-outline-variant/60 bg-md-surface-container-low px-5 py-2.5 text-sm text-md-on-surface shadow-sm transition-all duration-300 ease-md",
          "file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-md-on-surface",
          "placeholder:text-md-on-surface-variant/75",
          "hover:bg-md-surface-container-high hover:ring-md-outline/60",
          "focus-visible:outline-none focus-visible:bg-md-surface-container-high focus-visible:ring-2 focus-visible:ring-md-primary focus-visible:shadow-md",
          "disabled:cursor-not-allowed disabled:opacity-65 disabled:hover:bg-md-surface-container-low disabled:hover:ring-md-outline-variant/60",
          className
        )}
        ref={ref}
        {...props}
      />
    )
  }
)
Input.displayName = "Input"

export { Input }
