import { Check, Moon, Sun } from "lucide-react"
import { useTheme } from "./theme-provider"
import { Button } from "./ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu"

export function ThemeToggle() {
  const { theme, setTheme } = useTheme()

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size="icon"
          aria-label="Toggle theme"
          className="border-md-outline/50 text-md-on-surface hover:bg-md-primary/10 hover:text-md-primary"
        >
          <Sun className="h-[1.15rem] w-[1.15rem] rotate-0 scale-100 transition-transform duration-300 ease-md dark:-rotate-90 dark:scale-0" />
          <Moon className="absolute h-[1.15rem] w-[1.15rem] rotate-90 scale-0 transition-transform duration-300 ease-md dark:rotate-0 dark:scale-100" />
          <span className="sr-only">Toggle theme</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="rounded-2xl border-0 bg-md-surface-container shadow-lg p-1.5 text-md-on-surface"
      >
        <DropdownMenuItem
          onClick={() => setTheme("light")}
          className="flex items-center justify-between gap-2 rounded-xl focus:bg-md-secondary-container focus:text-md-on-secondary-container"
        >
          <span>Light</span>
          {theme === "light" && <Check className="h-3.5 w-3.5 text-md-primary" />}
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => setTheme("dark")}
          className="flex items-center justify-between gap-2 rounded-xl focus:bg-md-secondary-container focus:text-md-on-secondary-container"
        >
          <span>Dark</span>
          {theme === "dark" && <Check className="h-3.5 w-3.5 text-md-primary" />}
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => setTheme("system")}
          className="flex items-center justify-between gap-2 rounded-xl focus:bg-md-secondary-container focus:text-md-on-secondary-container"
        >
          <span>System</span>
          {theme === "system" && <Check className="h-3.5 w-3.5 text-md-primary" />}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
