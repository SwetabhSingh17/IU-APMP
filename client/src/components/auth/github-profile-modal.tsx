import { useState, useEffect } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { UserRole, extractGithubUsername, githubProfileSchema } from "@shared/schema";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AlertCircle, Github, ExternalLink, GitBranch, Mail, CheckCircle2 } from "lucide-react";
import { getSafeGithubUrl } from "@/components/github-badge";

/**
 * Non-dismissible onboarding modal shown to students upon login when their
 * GitHub profile details have not been submitted yet.
 */
export function GitHubProfileModal() {
  const { user } = useAuth();
  const { toast } = useToast();

  const [githubUsername, setGithubUsername] = useState("");
  const [githubProfileUrl, setGithubProfileUrl] = useState("");
  const [githubRepoUrl, setGithubRepoUrl] = useState("");
  const [githubEmail, setGithubEmail] = useState("");
  const [isUrlCustomized, setIsUrlCustomized] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  // Display only to authenticated students without GitHub info (after any forced password reset)
  const shouldOpen = Boolean(
    user &&
    user.role === UserRole.STUDENT &&
    !user.forcePasswordReset &&
    (!user.githubUsername || !user.githubProfileUrl)
  );

  useEffect(() => {
    if (shouldOpen && user) {
      setGithubUsername(user.githubUsername || "");
      setGithubProfileUrl(user.githubProfileUrl || "");
      setGithubRepoUrl(user.githubRepoUrl || "");
      setGithubEmail(user.githubEmail || user.email || "");
      setIsUrlCustomized(false);
      setErrorMessage("");
    }
  }, [shouldOpen, user]);

  const handleUsernameChange = (raw: string) => {
    setGithubUsername(raw);
    if (!isUrlCustomized) {
      const clean = extractGithubUsername(raw);
      setGithubProfileUrl(clean ? `https://github.com/${clean}` : "");
    }
  };

  const previewUsername = extractGithubUsername(githubUsername);
  const previewProfileUrl =
    (githubProfileUrl || (previewUsername ? `https://github.com/${previewUsername}` : "")).trim();
  const safePreviewProfileUrl = getSafeGithubUrl(previewProfileUrl);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage("");

    const parsed = githubProfileSchema.safeParse({
      githubUsername,
      githubProfileUrl,
      githubRepoUrl,
      githubEmail,
    });

    if (!parsed.success) {
      setErrorMessage(parsed.error.errors[0]?.message || "Please check your GitHub details.");
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await apiRequest("PATCH", "/api/user/github-profile", {
        githubUsername: parsed.data.githubUsername,
        githubProfileUrl: previewProfileUrl || `https://github.com/${parsed.data.githubUsername}`,
        githubRepoUrl: parsed.data.githubRepoUrl || "",
        githubEmail: parsed.data.githubEmail || "",
      });
      const updatedUser = await response.json();

      queryClient.setQueryData(["/api/user"], updatedUser);
      queryClient.invalidateQueries({
        predicate: (query) => {
          const key = query.queryKey[0];
          return typeof key === "string" && (
            key.startsWith("/api/students") ||
            key.startsWith("/api/student-groups") ||
            key.startsWith("/api/projects")
          );
        },
      });

      toast({
        title: "GitHub Profile Saved",
        description: `Linked @${updatedUser.githubUsername} for departmental tracking.`,
      });
    } catch (err: any) {
      const message = err?.message || "Failed to save GitHub profile details.";
      setErrorMessage(message);
      toast({
        title: "Could Not Save GitHub Profile",
        description: message,
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!shouldOpen) return null;

  return (
    <Dialog open={shouldOpen} onOpenChange={() => {}}>
      <DialogContent
        className="sm:max-w-lg bg-card/95 backdrop-blur-xl border border-primary/20 shadow-2xl [&>button]:hidden"
        onPointerDownOutside={(e) => e.preventDefault()}
        onEscapeKeyDown={(e) => e.preventDefault()}
      >
        <DialogHeader className="space-y-3">
          <div className="mx-auto w-12 h-12 rounded-full bg-zinc-900 dark:bg-zinc-800 border border-primary/30 flex items-center justify-center text-white shadow-sm">
            <Github className="w-6 h-6" />
          </div>
          <DialogTitle className="text-xl font-bold text-center text-foreground">
            Submit Department GitHub Profile
          </DialogTitle>
          <DialogDescription className="text-center text-sm text-muted-foreground">
            Required by the Department of Computer Application for project tracking. Your GitHub profile will be visible to your team, assigned supervisor, and project coordinators.
          </DialogDescription>
        </DialogHeader>

        {errorMessage && (
          <div className="bg-destructive/10 border border-destructive/30 rounded-2xl p-3 text-xs text-destructive flex items-center space-x-2">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 pt-1">
          <div className="space-y-1.5">
            <Label htmlFor="modal-github-username" className="text-xs font-semibold text-foreground">
              GitHub Username <span className="text-destructive">*</span>
            </Label>
            <div className="relative">
              <Github className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                id="modal-github-username"
                placeholder="e.g. octocat or https://github.com/octocat"
                value={githubUsername}
                onChange={(e) => handleUsernameChange(e.target.value)}
                className="pl-9 bg-background/60 font-mono text-sm"
                disabled={isSubmitting}
                autoFocus
                required
              />
            </div>
            {previewUsername && (
              <p className="text-[11px] text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3 shrink-0" />
                Normalized handle: <span className="font-mono font-semibold">@{previewUsername}</span>
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="modal-github-url" className="text-xs font-semibold text-foreground">
              GitHub Profile URL <span className="text-destructive">*</span>
            </Label>
            <div className="flex items-center gap-2">
              <Input
                id="modal-github-url"
                placeholder="https://github.com/username"
                value={githubProfileUrl}
                onChange={(e) => {
                  setIsUrlCustomized(true);
                  setGithubProfileUrl(e.target.value);
                }}
                className="bg-background/60 font-mono text-xs"
                disabled={isSubmitting}
                required
              />
              {safePreviewProfileUrl && (
                <a
                  href={safePreviewProfileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center h-10 w-10 rounded-full bg-md-secondary-container text-md-on-secondary-container hover:bg-md-secondary-container/80 active:scale-95 transition-all duration-200 ease-md shrink-0"
                  title="Test profile URL in new tab"
                >
                  <ExternalLink className="w-4 h-4" />
                </a>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="modal-github-repo" className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                <GitBranch className="w-3.5 h-3.5 text-muted-foreground" />
                Project Repo URL <span className="text-muted-foreground font-normal">(Optional)</span>
              </Label>
              <Input
                id="modal-github-repo"
                placeholder="https://github.com/user/project"
                value={githubRepoUrl}
                onChange={(e) => setGithubRepoUrl(e.target.value)}
                className="bg-background/60 font-mono text-xs"
                disabled={isSubmitting}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="modal-github-email" className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-muted-foreground" />
                Git Commit Email <span className="text-muted-foreground font-normal">(Optional)</span>
              </Label>
              <Input
                id="modal-github-email"
                type="email"
                placeholder="you@example.com"
                value={githubEmail}
                onChange={(e) => setGithubEmail(e.target.value)}
                className="bg-background/60 text-xs"
                disabled={isSubmitting}
              />
            </div>
          </div>

          <p className="text-[11px] text-muted-foreground">
            You can update or add your project repository link anytime later from <strong>Account Setting → GitHub Profile</strong>.
          </p>

          <div className="pt-1">
            <Button
              type="submit"
              className="w-full font-semibold shadow-md gap-2"
              disabled={isSubmitting || !previewUsername}
            >
              {isSubmitting ? (
                <>
                  <div className="w-4 h-4 border-2 border-primary-foreground border-t-transparent rounded-full animate-spin" />
                  <span>Saving GitHub Profile...</span>
                </>
              ) : (
                <>
                  <Github className="w-4 h-4" />
                  <span>Save &amp; Continue to Portal</span>
                </>
              )}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
