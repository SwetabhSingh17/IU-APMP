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

function getSafeGithubUrl(url?: string | null, fallbackUsername?: string | null): string | null {
  const candidate = (url || (fallbackUsername ? `https://github.com/${fallbackUsername}` : "")).trim();
  if (!candidate) return null;
  if (/^https?:\/\/(www\.)?github\.com\/.+/i.test(candidate)) {
    return candidate;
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
          "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-muted/70 text-muted-foreground border border-border/60",
          className
        )}
      >
        <Github className="w-3 h-3 opacity-60 shrink-0" />
        <span>Not linked</span>
      </span>
    );
  }

  return (
    <span className={cn("inline-flex items-center gap-1.5 flex-wrap", className)}>
      <a
        href={profileHref}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(e) => e.stopPropagation()}
        title={`Open GitHub profile: ${profileHref}`}
        className={cn(
          "inline-flex items-center gap-1 rounded-full font-medium transition-all duration-150",
          "bg-zinc-900 text-zinc-50 hover:bg-zinc-800 border border-zinc-700/70 shadow-2xs",
          "dark:bg-zinc-800/95 dark:text-zinc-100 dark:hover:bg-zinc-700 dark:border-zinc-600/70",
          "hover:border-primary/60 hover:ring-1 hover:ring-primary/30",
          compact ? "px-1.5 py-0.5 text-[10px]" : "px-2 py-0.5 text-[11px]"
        )}
      >
        <Github className={cn("shrink-0", compact ? "w-2.5 h-2.5" : "w-3 h-3")} />
        <span className="font-mono truncate max-w-[140px]">@{cleanUsername}</span>
        <ExternalLink className={cn("opacity-70 shrink-0", compact ? "w-2 h-2" : "w-2.5 h-2.5")} />
      </a>

      {repoHref && (
        <a
          href={repoHref}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          title={`Open project repository: ${repoHref}`}
          className={cn(
            "inline-flex items-center gap-1 rounded-full font-medium transition-all duration-150",
            "bg-primary/10 text-primary hover:bg-primary/20 border border-primary/25",
            compact ? "px-1.5 py-0.5 text-[10px]" : "px-2 py-0.5 text-[11px]"
          )}
        >
          <GitBranch className={cn("shrink-0", compact ? "w-2.5 h-2.5" : "w-3 h-3")} />
          <span>Repo</span>
          <ExternalLink className={cn("opacity-70 shrink-0", compact ? "w-2 h-2" : "w-2.5 h-2.5")} />
        </a>
      )}
    </span>
  );
}
