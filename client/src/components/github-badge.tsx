import { Github, ExternalLink, GitBranch } from "lucide-react";
import { cn } from "@/lib/utils";

interface GitHubBadgeProps {
  githubUsername?: string | null;
  githubProfileUrl?: string | null;
  githubRepoUrl?: string | null;
  compact?: boolean;
  showMissing?: boolean;
  showRepo?: boolean;
  className?: string;
}

export function getSafeGithubUrl(url?: string | null, fallbackUsername?: string | null): string | null {
  const candidate = (url || (fallbackUsername ? `https://github.com/${encodeURIComponent(fallbackUsername)}` : "")).trim();
  if (!candidate) return null;
  try {
    const parsed = new URL(candidate);
    const hostname = parsed.hostname.toLowerCase();
    if (
      parsed.protocol === "https:" &&
      !parsed.username &&
      !parsed.password &&
      (hostname === "github.com" || hostname === "www.github.com") &&
      parsed.pathname.length > 1
    ) {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

export function GitHubBadge({
  githubUsername,
  githubProfileUrl,
  githubRepoUrl,
  compact = false,
  showMissing = false,
  showRepo = false,
  className,
}: GitHubBadgeProps) {
  const cleanUsername = (githubUsername || "").trim().replace(/^@+/, "");
  const profileHref = getSafeGithubUrl(githubProfileUrl, cleanUsername);
  const repoHref = showRepo ? getSafeGithubUrl(githubRepoUrl) : null;

  if (!profileHref || !cleanUsername) {
    if (!showMissing) return null;
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1.5 rounded-full border border-md-outline/40 font-medium",
          "bg-md-surface-container-low text-md-on-surface-variant",
          compact ? "px-2.5 py-0.5 text-[10px]" : "px-3 py-1 text-xs",
          className
        )}
      >
        <Github className={cn("opacity-70 shrink-0", compact ? "w-2.5 h-2.5" : "w-3.5 h-3.5")} />
        <span>Not linked</span>
      </span>
    );
  }

  return (
    <span className={cn("inline-flex items-center gap-2 flex-wrap", className)}>
      <a
        href={profileHref}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(e) => e.stopPropagation()}
        title={`Open GitHub profile: ${profileHref}`}
        className={cn(
          "inline-flex items-center gap-1.5 rounded-full border-0 font-medium transition-all duration-300 ease-md",
          "bg-md-secondary-container text-md-on-secondary-container shadow-sm",
          "hover:bg-md-secondary-container/85 hover:shadow-md active:scale-95",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-md-primary focus-visible:ring-offset-2 focus-visible:ring-offset-md-surface",
          compact ? "px-2.5 py-0.5 text-[10px]" : "px-3.5 py-1.5 text-xs"
        )}
      >
        <Github className={cn("shrink-0", compact ? "w-2.5 h-2.5" : "w-3.5 h-3.5")} />
        <span className="truncate max-w-[140px]">@{cleanUsername}</span>
        <ExternalLink className={cn("opacity-70 shrink-0", compact ? "w-2 h-2" : "w-3 h-3")} />
      </a>

      {repoHref && (
        <a
          href={repoHref}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          title={`Open project repository: ${repoHref}`}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border-0 font-medium transition-all duration-300 ease-md",
            "bg-md-tertiary-container text-md-on-tertiary-container shadow-sm",
            "hover:bg-md-tertiary-container/85 hover:shadow-md active:scale-95",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-md-primary focus-visible:ring-offset-2 focus-visible:ring-offset-md-surface",
            compact ? "px-2.5 py-0.5 text-[10px]" : "px-3.5 py-1.5 text-xs"
          )}
        >
          <GitBranch className={cn("shrink-0", compact ? "w-2.5 h-2.5" : "w-3.5 h-3.5")} />
          <span>Repo</span>
          <ExternalLink className={cn("opacity-70 shrink-0", compact ? "w-2 h-2" : "w-3 h-3")} />
        </a>
      )}
    </span>
  );
}
