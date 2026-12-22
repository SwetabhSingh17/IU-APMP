import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { useCourseFilter } from "@/hooks/course-filter-context";
import { useToast } from "@/hooks/use-toast";
import MainLayout from "@/components/layout/main-layout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { SearchBar } from "@/components/ui/search-bar";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { GitHubBadge, getSafeGithubUrl } from "@/components/github-badge";
import { apiRequest } from "@/lib/queryClient";
import { createSearchDocument, filterBySearchQuery } from "@/lib/search-index";
import { UserRole } from "@shared/schema";
import {
  Github,
  GitBranch,
  ExternalLink,
  Copy,
  Check,
  RefreshCw,
  Download,
  GraduationCap,
  Users,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  Mail,
  Clock,
  FolderGit2,
} from "lucide-react";

interface IGitRepoUser {
  id: number;
  username: string;
  firstName: string;
  lastName: string;
  email: string;
  role: string;
  enrollmentNumber?: string | null;
  course?: string | null;
  empId?: string | null;
  prefix?: string | null;
  designation?: string | null;
  department?: string | null;
  mobile?: string | null;
  groupId?: number | null;
  githubUsername?: string | null;
  githubProfileUrl?: string | null;
  githubRepoUrl?: string | null;
  githubEmail?: string | null;
  githubUpdatedAt?: string | null;
  projectStatus?: string | null;
  topicCode?: string | null;
  topicTitle?: string | null;
  topicsCount?: number;
}

interface IStudentGroupInfo {
  id: number;
  name: string;
  projectTeamId?: string | null;
  course?: string | null;
  supervisorId?: number | null;
  supervisor?: {
    id: number;
    prefix?: string | null;
    firstName: string;
    lastName: string;
  } | null;
  members?: Array<{ id: number }>;
  project?: {
    topicId?: number;
    topicCode?: string | null;
    topicTitle?: string | null;
    status?: string | null;
  } | null;
}

type StatusFilter = "all" | "linked" | "with_repo" | "missing_profile" | "missing_repo";
type TabValue = "all" | "students" | "faculty" | "admins";

function getSafeRepoHref(rawUrl?: string | null): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  const upgraded = trimmed.replace(/^http:\/\//i, "https://");
  return getSafeGithubUrl(upgraded);
}

function formatRepoLabel(rawUrl?: string | null): string {
  const safe = getSafeRepoHref(rawUrl);
  if (!safe) return "";
  try {
    const parsed = new URL(safe);
    const parts = parsed.pathname.split("/").filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0]}/${parts[1]}`;
    }
    return parsed.pathname.replace(/^\//, "");
  } catch {
    return rawUrl?.trim() || "";
  }
}

function getFullName(u: IGitRepoUser): string {
  const prefix = u.prefix ? `${u.prefix.trim()} ` : "";
  return `${prefix}${u.firstName} ${u.lastName}`.trim();
}

function getRoleLabel(role: string): string {
  switch (role) {
    case UserRole.ADMIN:
      return "Admin";
    case UserRole.COORDINATOR:
      return "Coordinator";
    case UserRole.SUPERVISOR:
      return "Supervisor";
    case UserRole.STUDENT:
      return "Student";
    default:
      return role;
  }
}

function getRoleBadgeClasses(role: string): string {
  switch (role) {
    case UserRole.ADMIN:
      return "bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300 border-red-200/70 dark:border-red-800/50";
    case UserRole.COORDINATOR:
      return "bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300 border-purple-200/70 dark:border-purple-800/50";
    case UserRole.SUPERVISOR:
      return "bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300 border-blue-200/70 dark:border-blue-800/50";
    case UserRole.STUDENT:
      return "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200/70 dark:border-emerald-800/50";
    default:
      return "bg-md-secondary-container text-md-on-secondary-container border-transparent";
  }
}

function hasLinkedProfile(u: IGitRepoUser): boolean {
  return Boolean((u.githubUsername && u.githubUsername.trim()) || (u.githubProfileUrl && u.githubProfileUrl.trim()));
}

function hasLinkedRepo(u: IGitRepoUser): boolean {
  return Boolean(u.githubRepoUrl && u.githubRepoUrl.trim());
}

function formatUpdatedAt(value?: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? "");
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export default function GitRepositories() {
  const { user } = useAuth();
  const { toast } = useToast();
  const { courseFilter, getCourseQuery } = useCourseFilter();

  const [activeTab, setActiveTab] = useState<TabValue>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const courseQuery = getCourseQuery();
  const usersUrl = courseQuery ? `/api/users?${courseQuery}&limit=all` : "/api/users?limit=all";
  const groupsUrl = courseQuery ? `/api/student-groups?${courseQuery}` : "/api/student-groups";
  const canAccess = !!user && (user.role === UserRole.ADMIN || user.role === UserRole.COORDINATOR);

  // Strictly read-only queries against existing endpoints (no DB changes)
  const {
    data: users = [],
    isLoading: isLoadingUsers,
    isFetching: isFetchingUsers,
    error: usersError,
    refetch: refetchUsers,
  } = useQuery<IGitRepoUser[]>({
    queryKey: [`/api/users${courseQuery ? `?${courseQuery}` : ""}`],
    enabled: canAccess,
    queryFn: async () => {
      const response = await apiRequest("GET", usersUrl);
      const data = await response.json();
      return Array.isArray(data) ? data : data.data || [];
    },
  });

  const {
    data: groups = [],
    isLoading: isLoadingGroups,
    isFetching: isFetchingGroups,
    refetch: refetchGroups,
  } = useQuery<IStudentGroupInfo[]>({
    queryKey: [`/api/student-groups/all${courseQuery ? `?${courseQuery}` : ""}`],
    enabled: canAccess,
    queryFn: async () => {
      const response = await apiRequest("GET", groupsUrl);
      const data = await response.json();
      return Array.isArray(data) ? data : [];
    },
  });

  // Build lookup maps for teams and faculty mentored counts
  const { groupById, groupByMemberId, mentoredTeamsCountBySupervisor } = useMemo(() => {
    const byId = new Map<number, IStudentGroupInfo>();
    const byMember = new Map<number, IStudentGroupInfo>();
    const mentoredCount = new Map<number, number>();

    for (const grp of groups) {
      byId.set(grp.id, grp);
      if (grp.supervisorId) {
        mentoredCount.set(grp.supervisorId, (mentoredCount.get(grp.supervisorId) || 0) + 1);
      }
      if (Array.isArray(grp.members)) {
        for (const member of grp.members) {
          if (member && typeof member.id === "number") {
            byMember.set(member.id, grp);
          }
        }
      }
    }

    return {
      groupById: byId,
      groupByMemberId: byMember,
      mentoredTeamsCountBySupervisor: mentoredCount,
    };
  }, [groups]);

  const getStudentGroup = (u: IGitRepoUser): IStudentGroupInfo | undefined => {
    return groupByMemberId.get(u.id) || (u.groupId ? groupById.get(u.groupId) : undefined);
  };

  // Partition users into Students, Faculty (Supervisors & Coordinators), and Admins
  const studentsAll = useMemo(
    () => users.filter((u) => u.role === UserRole.STUDENT),
    [users]
  );
  const facultyAll = useMemo(
    () => users.filter((u) => u.role === UserRole.SUPERVISOR || u.role === UserRole.COORDINATOR),
    [users]
  );
  const adminsAll = useMemo(
    () => users.filter((u) => u.role === UserRole.ADMIN),
    [users]
  );

  // KPI metrics (across current course filter)
  const metrics = useMemo(() => {
    const studentLinked = studentsAll.filter(hasLinkedProfile).length;
    const facultyLinked = facultyAll.filter(hasLinkedProfile).length;
    const adminLinked = adminsAll.filter(hasLinkedProfile).length;
    const totalLinked = studentLinked + facultyLinked + adminLinked;
    const totalRepos = users.filter(hasLinkedRepo).length;
    const studentRepos = studentsAll.filter(hasLinkedRepo).length;
    const facultyRepos = facultyAll.filter(hasLinkedRepo).length;
    const totalMissing = Math.max(0, users.length - totalLinked);

    return {
      totalUsers: users.length,
      totalLinked,
      totalRepos,
      totalMissing,
      studentTotal: studentsAll.length,
      studentLinked,
      studentRepos,
      studentRate: studentsAll.length > 0 ? Math.round((studentLinked / studentsAll.length) * 100) : 0,
      facultyTotal: facultyAll.length,
      facultyLinked,
      facultyRepos,
      facultyRate: facultyAll.length > 0 ? Math.round((facultyLinked / facultyAll.length) * 100) : 0,
    };
  }, [users, studentsAll, facultyAll, adminsAll]);

  // Apply search & status filters uniformly across tabs
  const applyFilters = (list: IGitRepoUser[]): IGitRepoUser[] => {
    const statusFiltered = list.filter((u) => {
      const linked = hasLinkedProfile(u);
      const repo = hasLinkedRepo(u);
      switch (statusFilter) {
        case "linked":
          return linked;
        case "with_repo":
          return repo;
        case "missing_profile":
          return !linked;
        case "missing_repo":
          return !repo;
        default:
          return true;
      }
    });

    return filterBySearchQuery(statusFiltered, searchQuery, (u) => {
      const grp = u.role === UserRole.STUDENT ? getStudentGroup(u) : undefined;
      return createSearchDocument(
        getFullName(u),
        u.username,
        u.email,
        u.role,
        getRoleLabel(u.role),
        u.enrollmentNumber,
        u.empId,
        u.course,
        u.department,
        u.designation,
        u.githubUsername,
        u.githubProfileUrl,
        u.githubRepoUrl,
        u.githubEmail,
        grp?.projectTeamId,
        grp?.name,
        grp?.project?.topicCode,
        grp?.project?.topicTitle,
        u.topicCode,
        u.topicTitle
      );
    });
  };

  const filteredAll = useMemo(() => applyFilters(users), [users, searchQuery, statusFilter, groupById, groupByMemberId]);
  const filteredStudents = useMemo(() => applyFilters(studentsAll), [studentsAll, searchQuery, statusFilter, groupById, groupByMemberId]);
  const filteredFaculty = useMemo(() => applyFilters(facultyAll), [facultyAll, searchQuery, statusFilter]);
  const filteredAdmins = useMemo(() => applyFilters(adminsAll), [adminsAll, searchQuery, statusFilter]);

  const activeRows = useMemo(() => {
    switch (activeTab) {
      case "students":
        return filteredStudents;
      case "faculty":
        return filteredFaculty;
      case "admins":
        return filteredAdmins;
      default:
        return filteredAll;
    }
  }, [activeTab, filteredAll, filteredStudents, filteredFaculty, filteredAdmins]);

  const handleCopy = async (text: string, key: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      toast({
        title: "Copied to clipboard",
        description: `${label} copied.`,
      });
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      toast({
        title: "Copy failed",
        description: "Unable to access clipboard in this browser.",
        variant: "destructive",
      });
    }
  };

  const handleRefresh = () => {
    refetchUsers();
    refetchGroups();
  };

  const handleExportCsv = () => {
    if (activeRows.length === 0) {
      toast({
        title: "Nothing to export",
        description: "There are no rows matching the current filter.",
        variant: "destructive",
      });
      return;
    }

    const headers = [
      "Name",
      "Role",
      "ID / Enrollment",
      "Course / Department",
      "Team / Assignments",
      "GitHub Username",
      "GitHub Profile URL",
      "GitHub Repository URL",
      "GitHub Email",
      "Status",
      "Last Updated",
    ];

    const lines = [headers.map(escapeCsvCell).join(",")];

    for (const u of activeRows) {
      const linked = hasLinkedProfile(u);
      const repo = hasLinkedRepo(u);
      const status = repo ? "Repo Linked" : linked ? "Profile Linked" : "Not Linked";
      const isStudent = u.role === UserRole.STUDENT;
      const grp = isStudent ? getStudentGroup(u) : undefined;
      const idValue = isStudent ? u.enrollmentNumber || u.username : u.empId || u.username;
      const orgValue = isStudent ? u.course || "" : [u.designation, u.department].filter(Boolean).join(" • ");
      const assignmentValue = isStudent
        ? [grp?.projectTeamId || grp?.name, grp?.project?.topicCode || u.topicCode]
            .filter(Boolean)
            .join(" / ")
        : `${mentoredTeamsCountBySupervisor.get(u.id) || 0} teams, ${u.topicsCount ?? 0} topics`;

      lines.push(
        [
          getFullName(u),
          getRoleLabel(u.role),
          idValue,
          orgValue,
          assignmentValue,
          u.githubUsername || "",
          u.githubProfileUrl || "",
          u.githubRepoUrl || "",
          u.githubEmail || "",
          status,
          u.githubUpdatedAt ? new Date(u.githubUpdatedAt).toISOString() : "",
        ]
          .map(escapeCsvCell)
          .join(",")
      );
    }

    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const scope = courseFilter === "all" ? "all-courses" : courseFilter.toLowerCase();
    const date = new Date().toISOString().split("T")[0];
    link.href = url;
    link.download = `git-repositories-${activeTab}-${scope}-${date}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    toast({
      title: "CSV Exported",
      description: `Exported ${activeRows.length} record${activeRows.length === 1 ? "" : "s"} (read-only export).`,
    });
  };

  const renderStatusPill = (u: IGitRepoUser) => {
    const linked = hasLinkedProfile(u);
    const repo = hasLinkedRepo(u);

    if (repo) {
      return (
        <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800/50 whitespace-nowrap">
          <CheckCircle2 className="w-3 h-3 shrink-0" />
          Repo Linked
        </span>
      );
    }
    if (linked) {
      return (
        <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300 border border-blue-200/70 dark:border-blue-800/50 whitespace-nowrap">
          <Github className="w-3 h-3 shrink-0" />
          Profile Only
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200/70 dark:border-amber-800/50 whitespace-nowrap">
        <AlertCircle className="w-3 h-3 shrink-0" />
        Not Linked
      </span>
    );
  };

  const renderTable = (rows: IGitRepoUser[], mode: TabValue) => {
    if (isLoadingUsers || isLoadingGroups) {
      return (
        <div className="space-y-3 py-4">
          {Array.from({ length: 6 }).map((_, idx) => (
            <Skeleton key={idx} className="h-14 w-full rounded-xl" />
          ))}
        </div>
      );
    }

    if (usersError) {
      return (
        <div className="flex flex-col items-center justify-center py-12 text-center">
          <AlertCircle className="w-10 h-10 text-destructive mb-3" />
          <p className="text-sm font-medium text-md-on-surface">
            Unable to load GitHub repository records
          </p>
          <p className="text-xs text-md-on-surface-variant mt-1 mb-4">
            {(usersError as Error)?.message || "Please try refreshing the page."}
          </p>
          <Button variant="outline" size="sm" onClick={handleRefresh} className="rounded-full">
            <RefreshCw className="w-4 h-4 mr-1.5" />
            Retry
          </Button>
        </div>
      );
    }

    if (rows.length === 0) {
      return (
        <div className="flex flex-col items-center justify-center py-14 text-center">
          <div className="w-12 h-12 rounded-2xl bg-md-surface-container-high flex items-center justify-center mb-3">
            <FolderGit2 className="w-6 h-6 text-md-on-surface-variant" />
          </div>
          <p className="text-sm font-medium text-md-on-surface">No matching users found</p>
          <p className="text-xs text-md-on-surface-variant mt-1 max-w-sm">
            Try clearing your search query or changing the link status filter.
          </p>
          {(searchQuery || statusFilter !== "all") && (
            <Button
              variant="outline"
              size="sm"
              className="mt-4 rounded-full"
              onClick={() => {
                setSearchQuery("");
                setStatusFilter("all");
              }}
            >
              Reset Filters
            </Button>
          )}
        </div>
      );
    }

    return (
      <div className="overflow-x-auto rounded-xl border border-md-outline-variant/40">
        <Table>
          <TableHeader>
            <TableRow className="bg-md-surface-container-low/60 hover:bg-md-surface-container-low/60">
              <TableHead className="min-w-[220px]">
                {mode === "students" ? "Student" : mode === "faculty" ? "Faculty Member" : mode === "admins" ? "Administrator" : "User"}
              </TableHead>
              <TableHead className="min-w-[170px]">
                {mode === "students" ? "Team & Project" : mode === "faculty" ? "Assignments" : "Context"}
              </TableHead>
              <TableHead className="min-w-[190px]">GitHub Profile</TableHead>
              <TableHead className="min-w-[210px]">Repository</TableHead>
              <TableHead className="min-w-[170px]">GitHub Email</TableHead>
              <TableHead className="min-w-[120px]">Status</TableHead>
              <TableHead className="min-w-[115px] text-right">Updated</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((u) => {
              const isStudent = u.role === UserRole.STUDENT;
              const grp = isStudent ? getStudentGroup(u) : undefined;
              const fullName = getFullName(u);
              const initials = `${u.firstName?.charAt(0) || ""}${u.lastName?.charAt(0) || ""}`.toUpperCase() || "?";
              const profileHref = getSafeGithubUrl(u.githubProfileUrl, u.githubUsername || undefined);
              const repoHref = getSafeRepoHref(u.githubRepoUrl);
              const repoLabel = formatRepoLabel(u.githubRepoUrl);
              const mentoredCount = mentoredTeamsCountBySupervisor.get(u.id) || 0;
              const profileCopyKey = `profile-${u.id}`;
              const repoCopyKey = `repo-${u.id}`;

              return (
                <TableRow key={u.id} className="hover:bg-md-surface-container-low/50">
                  {/* User Info */}
                  <TableCell>
                    <div className="flex items-start gap-3">
                      <div className="w-9 h-9 shrink-0 rounded-full bg-md-primary-container text-md-on-primary-container flex items-center justify-center text-xs font-semibold">
                        {initials}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-medium text-sm text-md-on-surface truncate">
                            {fullName}
                          </span>
                          {mode !== "students" && mode !== "admins" && (
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium border ${getRoleBadgeClasses(u.role)}`}
                            >
                              {getRoleLabel(u.role)}
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-md-on-surface-variant mt-0.5 flex items-center gap-1.5 flex-wrap">
                          {isStudent ? (
                            <>
                              {u.enrollmentNumber && (
                                <span className="font-mono">{u.enrollmentNumber}</span>
                              )}
                              {u.course && (
                                <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-4 font-medium">
                                  {u.course}
                                </Badge>
                              )}
                            </>
                          ) : (
                            <>
                              {u.empId && <span className="font-mono">{u.empId}</span>}
                              {u.designation && <span>{u.designation}</span>}
                              {!u.empId && !u.designation && <span className="truncate">{u.email}</span>}
                            </>
                          )}
                        </div>
                        {!isStudent && u.department && (
                          <div className="text-[11px] text-md-on-surface-variant/80 truncate mt-0.5">
                            {u.department}
                          </div>
                        )}
                      </div>
                    </div>
                  </TableCell>

                  {/* Team / Project / Assignments */}
                  <TableCell>
                    {isStudent ? (
                      <div className="space-y-0.5">
                        {grp ? (
                          <div className="text-xs font-medium text-md-on-surface">
                            {grp.projectTeamId || grp.name}
                          </div>
                        ) : (
                          <div className="text-xs text-md-on-surface-variant italic">No team</div>
                        )}
                        {(grp?.project?.topicCode || u.topicCode) ? (
                          <div className="text-[11px] text-md-on-surface-variant truncate max-w-[200px]" title={grp?.project?.topicTitle || u.topicTitle || ""}>
                            <span className="font-mono text-md-primary font-medium">
                              {grp?.project?.topicCode || u.topicCode}
                            </span>
                            {(grp?.project?.topicTitle || u.topicTitle) && (
                              <span> • {grp?.project?.topicTitle || u.topicTitle}</span>
                            )}
                          </div>
                        ) : (
                          <div className="text-[11px] text-md-on-surface-variant/75">No topic assigned</div>
                        )}
                      </div>
                    ) : u.role === UserRole.ADMIN ? (
                      <span className="text-xs text-md-on-surface-variant truncate block max-w-[200px]" title={u.email}>
                        {u.email}
                      </span>
                    ) : (
                      <div className="flex flex-col gap-0.5 text-xs text-md-on-surface-variant">
                        <span>
                          <span className="font-medium text-md-on-surface">{mentoredCount}</span>{" "}
                          {mentoredCount === 1 ? "team mentored" : "teams mentored"}
                        </span>
                        <span className="text-[11px]">
                          <span className="font-medium text-md-on-surface">{u.topicsCount ?? 0}</span>{" "}
                          {(u.topicsCount ?? 0) === 1 ? "topic submitted" : "topics submitted"}
                        </span>
                      </div>
                    )}
                  </TableCell>

                  {/* GitHub Profile */}
                  <TableCell>
                    <div className="flex items-center gap-1.5">
                      <GitHubBadge
                        compact
                        showMissing
                        githubUsername={u.githubUsername}
                        githubProfileUrl={profileHref || undefined}
                      />
                      {profileHref && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6 rounded-full text-md-on-surface-variant hover:text-md-primary shrink-0"
                          title="Copy GitHub profile URL"
                          onClick={() => handleCopy(profileHref, profileCopyKey, "Profile URL")}
                        >
                          {copiedKey === profileCopyKey ? (
                            <Check className="w-3 h-3 text-emerald-600" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                        </Button>
                      )}
                    </div>
                  </TableCell>

                  {/* GitHub Repository */}
                  <TableCell>
                    {repoHref ? (
                      <div className="flex items-center gap-1.5 min-w-0">
                        <a
                          href={repoHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          title={repoHref}
                          className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium bg-md-tertiary-container text-md-on-tertiary-container hover:bg-md-tertiary-container/85 transition-colors max-w-[200px]"
                        >
                          <GitBranch className="w-3 h-3 shrink-0" />
                          <span className="truncate font-mono">{repoLabel || "Repository"}</span>
                          <ExternalLink className="w-2.5 h-2.5 opacity-70 shrink-0" />
                        </a>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6 rounded-full text-md-on-surface-variant hover:text-md-primary shrink-0"
                          title="Copy repository URL"
                          onClick={() => handleCopy(repoHref, repoCopyKey, "Repository URL")}
                        >
                          {copiedKey === repoCopyKey ? (
                            <Check className="w-3 h-3 text-emerald-600" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                        </Button>
                      </div>
                    ) : u.githubRepoUrl ? (
                      <span className="text-xs text-md-on-surface-variant font-mono truncate block max-w-[200px]" title={u.githubRepoUrl}>
                        {u.githubRepoUrl}
                      </span>
                    ) : (
                      <span className="text-xs text-md-on-surface-variant/70">Not added</span>
                    )}
                  </TableCell>

                  {/* GitHub Email */}
                  <TableCell>
                    {u.githubEmail ? (
                      <div className="flex items-center gap-1.5 text-xs text-md-on-surface-variant min-w-0">
                        <Mail className="w-3 h-3 shrink-0 opacity-70" />
                        <span className="truncate max-w-[180px]" title={u.githubEmail}>
                          {u.githubEmail}
                        </span>
                      </div>
                    ) : (
                      <span className="text-xs text-md-on-surface-variant/60">—</span>
                    )}
                  </TableCell>

                  {/* Link Status */}
                  <TableCell>{renderStatusPill(u)}</TableCell>

                  {/* Updated At */}
                  <TableCell className="text-right">
                    <span className="inline-flex items-center justify-end gap-1 text-xs text-md-on-surface-variant whitespace-nowrap">
                      {u.githubUpdatedAt && <Clock className="w-3 h-3 opacity-60 shrink-0" />}
                      {formatUpdatedAt(u.githubUpdatedAt)}
                    </span>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    );
  };

  return (
    <MainLayout>
      <div className="space-y-6">
        {/* Page Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-2xl font-semibold tracking-tight text-md-on-surface">
                Git Repositories
              </h1>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-md-secondary-container text-md-on-secondary-container">
                <ShieldCheck className="w-3 h-3" />
                Read-only view
              </span>
              {courseFilter !== "all" && (
                <Badge variant="outline" className="text-xs font-medium">
                  Course: {courseFilter}
                </Badge>
              )}
            </div>
            <p className="text-sm text-md-on-surface-variant mt-1">
              View linked GitHub profiles, project repositories, and submission coverage for both students and faculty.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Button
              variant="outline"
              size="sm"
              onClick={handleRefresh}
              disabled={isFetchingUsers || isFetchingGroups}
              className="rounded-full"
            >
              <RefreshCw
                className={`w-4 h-4 mr-1.5 ${isFetchingUsers || isFetchingGroups ? "animate-spin" : ""}`}
              />
              Refresh
            </Button>
            <Button
              size="sm"
              onClick={handleExportCsv}
              disabled={activeRows.length === 0 || isLoadingUsers}
              className="rounded-full"
            >
              <Download className="w-4 h-4 mr-1.5" />
              Export CSV
            </Button>
          </div>
        </div>

        {/* Summary KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card className="border-md-outline-variant/40 bg-md-surface-container-low/80">
            <CardContent className="p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-md-on-surface-variant uppercase tracking-wide">
                  Students Linked
                </span>
                <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 flex items-center justify-center">
                  <Users className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-3 flex items-baseline gap-2">
                <span className="text-2xl font-semibold text-md-on-surface">
                  {isLoadingUsers ? "—" : `${metrics.studentLinked}/${metrics.studentTotal}`}
                </span>
                {!isLoadingUsers && (
                  <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                    {metrics.studentRate}%
                  </span>
                )}
              </div>
              <div className="mt-2.5 h-1.5 w-full rounded-full bg-md-surface-container-high overflow-hidden">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                  style={{ width: `${metrics.studentRate}%` }}
                />
              </div>
              <p className="text-[11px] text-md-on-surface-variant mt-2">
                {metrics.studentRepos} with repository link
              </p>
            </CardContent>
          </Card>

          <Card className="border-md-outline-variant/40 bg-md-surface-container-low/80">
            <CardContent className="p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-md-on-surface-variant uppercase tracking-wide">
                  Faculty Linked
                </span>
                <div className="w-8 h-8 rounded-xl bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 flex items-center justify-center">
                  <GraduationCap className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-3 flex items-baseline gap-2">
                <span className="text-2xl font-semibold text-md-on-surface">
                  {isLoadingUsers ? "—" : `${metrics.facultyLinked}/${metrics.facultyTotal}`}
                </span>
                {!isLoadingUsers && (
                  <span className="text-xs font-medium text-blue-700 dark:text-blue-400">
                    {metrics.facultyRate}%
                  </span>
                )}
              </div>
              <div className="mt-2.5 h-1.5 w-full rounded-full bg-md-surface-container-high overflow-hidden">
                <div
                  className="h-full rounded-full bg-blue-500 transition-all duration-300"
                  style={{ width: `${metrics.facultyRate}%` }}
                />
              </div>
              <p className="text-[11px] text-md-on-surface-variant mt-2">
                {metrics.facultyRepos} with repository link
              </p>
            </CardContent>
          </Card>

          <Card className="border-md-outline-variant/40 bg-md-surface-container-low/80">
            <CardContent className="p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-md-on-surface-variant uppercase tracking-wide">
                  Repositories Added
                </span>
                <div className="w-8 h-8 rounded-xl bg-md-tertiary-container text-md-on-tertiary-container flex items-center justify-center">
                  <GitBranch className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-3 flex items-baseline gap-2">
                <span className="text-2xl font-semibold text-md-on-surface">
                  {isLoadingUsers ? "—" : metrics.totalRepos}
                </span>
              </div>
              <p className="text-[11px] text-md-on-surface-variant mt-2">
                Across {metrics.totalLinked} linked GitHub accounts
              </p>
            </CardContent>
          </Card>

          <Card className="border-md-outline-variant/40 bg-md-surface-container-low/80">
            <CardContent className="p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-md-on-surface-variant uppercase tracking-wide">
                  Not Yet Linked
                </span>
                <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 flex items-center justify-center">
                  <AlertCircle className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-3 flex items-baseline gap-2">
                <span className="text-2xl font-semibold text-md-on-surface">
                  {isLoadingUsers ? "—" : metrics.totalMissing}
                </span>
              </div>
              <p className="text-[11px] text-md-on-surface-variant mt-2">
                Users without a GitHub profile linked in Settings
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Directory Card */}
        <Card className="border-md-outline-variant/40">
          <CardHeader className="pb-4">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
              <div>
                <CardTitle className="text-lg flex items-center gap-2">
                  <Github className="w-5 h-5 text-md-primary" />
                  Linked GitHub Directory
                </CardTitle>
                <CardDescription className="mt-1">
                  Students and faculty can link or update their own GitHub details under Account Setting → GitHub Profile.
                </CardDescription>
              </div>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full md:w-auto">
                <SearchBar
                  size="sm"
                  placeholder="Search name, ID, team, @github, repo..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onClear={() => setSearchQuery("")}
                  containerClassName="w-full sm:w-72"
                />
                <Select
                  value={statusFilter}
                  onValueChange={(value) => setStatusFilter(value as StatusFilter)}
                >
                  <SelectTrigger className="rounded-full h-10 w-full sm:w-44 text-xs font-medium">
                    <SelectValue placeholder="Filter status" />
                  </SelectTrigger>
                  <SelectContent className="rounded-2xl">
                    <SelectItem value="all">All Statuses</SelectItem>
                    <SelectItem value="linked">Profile Linked</SelectItem>
                    <SelectItem value="with_repo">Has Repository</SelectItem>
                    <SelectItem value="missing_profile">Missing Profile</SelectItem>
                    <SelectItem value="missing_repo">Missing Repository</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardHeader>

          <CardContent>
            <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as TabValue)}>
              <TabsList className="mb-4 flex-wrap h-auto">
                <TabsTrigger value="all">All ({filteredAll.length})</TabsTrigger>
                <TabsTrigger value="students">Students ({filteredStudents.length})</TabsTrigger>
                <TabsTrigger value="faculty">Faculty ({filteredFaculty.length})</TabsTrigger>
                <TabsTrigger value="admins">Admins ({filteredAdmins.length})</TabsTrigger>
              </TabsList>

              <TabsContent value="all" className="mt-0">
                {renderTable(filteredAll, "all")}
              </TabsContent>
              <TabsContent value="students" className="mt-0">
                {renderTable(filteredStudents, "students")}
              </TabsContent>
              <TabsContent value="faculty" className="mt-0">
                {renderTable(filteredFaculty, "faculty")}
              </TabsContent>
              <TabsContent value="admins" className="mt-0">
                {renderTable(filteredAdmins, "admins")}
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>
      </div>
    </MainLayout>
  );
}
