import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-medium tracking-[0.01em] transition-all duration-300 ease-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-md-primary focus-visible:ring-offset-2 focus-visible:ring-offset-md-surface disabled:pointer-events-none disabled:opacity-50 disabled:cursor-not-allowed [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 active:scale-95 motion-reduce:transition-none motion-reduce:active:scale-100",
  {
    variants: {
      variant: {
        default:
          "bg-md-primary text-md-on-primary shadow-none hover:bg-md-primary/90 hover:shadow-md active:bg-md-primary/80",
        destructive:
          "bg-md-error text-md-on-error shadow-none hover:bg-md-error/90 hover:shadow-md active:bg-md-error/80",
        outline:
          "border border-md-outline bg-transparent text-md-primary hover:bg-md-primary/5 active:bg-md-primary/10",
        secondary:
          "bg-md-secondary-container text-md-on-secondary-container hover:bg-md-secondary-container/90 hover:shadow-sm active:bg-md-secondary-container/80",
        ghost:
          "bg-transparent text-md-primary hover:bg-md-primary/10 active:bg-md-primary/5",
        fab:
          "rounded-2xl bg-md-tertiary text-md-on-tertiary shadow-md hover:bg-md-tertiary/90 hover:shadow-xl active:bg-md-tertiary/80",
        link:
          "text-md-primary underline-offset-4 hover:underline active:scale-100",
      },
      size: {
        default: "h-10 px-6 py-2",
        sm: "h-9 px-5 text-xs",
        lg: "h-12 px-8 text-base",
        icon: "h-10 w-10 p-0",
        fab: "h-14 w-14 p-0",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button"
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    )
  }
)
Button.displayName = "Button"

export { Button, buttonVariants }
