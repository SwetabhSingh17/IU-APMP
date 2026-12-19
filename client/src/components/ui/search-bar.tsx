import * as React from "react";
import { Search, X } from "lucide-react";
import { cn } from "@/lib/utils";

export interface SearchBarProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "size"> {
  size?: "default" | "sm";
  containerClassName?: string;
  onClear?: () => void;
}

const SearchBar = React.forwardRef<HTMLInputElement, SearchBarProps>(
  (
    {
      className,
      containerClassName,
      size = "default",
      value,
      onChange,
      onClear,
      type = "search",
      ...props
    },
    ref
  ) => {
    const hasValue = typeof value === "string" ? value.length > 0 : Boolean(value);
    const showClear = hasValue && Boolean(onClear);

    return (
      <div className={cn("relative w-full group", containerClassName)}>
        <Search
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute top-1/2 -translate-y-1/2 text-md-on-surface-variant transition-colors duration-200 ease-md group-focus-within:text-md-primary",
            size === "sm" ? "left-3.5 h-4 w-4" : "left-4 h-4 w-4"
          )}
        />
        <input
          ref={ref}
          type={type}
          value={value}
          onChange={onChange}
          className={cn(
            "flex w-full rounded-full border-0 ring-1 ring-inset ring-md-outline-variant/60 bg-md-surface-container-low text-sm text-md-on-surface shadow-sm transition-all duration-300 ease-md",
            "placeholder:text-md-on-surface-variant/75",
            "hover:bg-md-surface-container-high hover:ring-md-outline/60",
            "focus-visible:outline-none focus-visible:bg-md-surface-container-high focus-visible:ring-2 focus-visible:ring-md-primary focus-visible:shadow-md",
            "disabled:cursor-not-allowed disabled:opacity-50",
            "[&::-webkit-search-cancel-button]:appearance-none [&::-webkit-search-decoration]:appearance-none",
            size === "sm" ? "h-10 pl-10" : "h-12 pl-11",
            showClear ? "pr-10" : "pr-5",
            className
          )}
          {...props}
        />
        {showClear && (
          <button
            type="button"
            onClick={onClear}
            aria-label="Clear search"
            className={cn(
              "absolute right-2 top-1/2 -translate-y-1/2 inline-flex items-center justify-center rounded-full text-md-on-surface-variant transition-all duration-200 ease-md hover:bg-md-primary/10 hover:text-md-primary active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-md-primary",
              size === "sm" ? "h-6 w-6" : "h-7 w-7"
            )}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    );
  }
);
SearchBar.displayName = "SearchBar";

export { SearchBar };
