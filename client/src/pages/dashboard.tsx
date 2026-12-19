import { useAuth } from "@/hooks/use-auth";
import { useQuery, useMutation } from "@tanstack/react-query";
import {
  FileText,
  CheckCircle,
  Clock,
  AlertTriangle,
  CheckSquare,
  Users,
  Bell,
  AlertCircle,
  ShieldAlert,
  GraduationCap,
  Award,
  FolderGit2,
  ArrowRight,
  BookOpen,
  UserCheck,
  BarChart3,
  Settings,
} from "lucide-react";
import MainLayout from "@/components/layout/main-layout";
import StatsCard from "@/components/dashboard/stats-card";
import Progress3D from "@/components/dashboard/progress-3d";
import ActivityItem from "@/components/dashboard/activity-item";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Progress } from "@/components/ui/progress";
import { Link, useLocation } from "wouter";
import { UserRole, ProjectTopic, User, IEnrollmentConflict, ISupervisorConflict } from "@shared/schema";
import { Badge } from "@/components/ui/badge";
import { useCourseFilter } from "@/hooks/course-filter-context";
import { useState } from "react";
import Modal from "@/components/ui/modal";
import { SupervisorConflictModal } from "@/components/admin/supervisor-conflict-modal";
import { GitHubBadge } from "@/components/github-badge";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";

interface CourseMetrics {
  students: number;
  projects: number;
  groups: number;
  avgProgress: number;
  githubLinked: number;
}

interface AdminCoordinatorOverview {
  totalStudents: number;
  bcaStudents: number;
  mcaStudents: number;
  totalSupervisors: number;
  activeSupervisors: number;
  totalCoordinators: number;
  totalTopics: number;
  availableTopics: number;
  rejectedTopics: number;
  pendingSupervisorTopics: number;
  totalGroups: number;
  teamsWithTopic: number;
  teamsWithSupervisor: number;
  evaluatedProjects: number;
  pendingEvaluations: number;
  averageScore: number;
  githubLinkedStudents: number;
  githubMissingStudents: number;
  githubComplianceRate: number;
  courseBreakdown: {
    BCA: CourseMetrics;
    MCA: CourseMetrics;
  };
}

interface MentoredStudentRow {
  projectId: number;
  studentId: number;
  firstName: string;
  lastName: string;
  enrollmentNumber: string | null;
  email: string;
  course: string | null;
  groupId: number | null;
  groupName: string | null;
  projectTeamId: string | null;
  topicId: number;
  topicCode: string | null;
  topicTitle: string;
  progress: number;
  status: string;
  score: number | null;
  feedback: string | null;
  githubUsername: string | null;
  githubProfileUrl: string | null;
  githubRepoUrl: string | null;
}

interface SupervisorTopicSummary {
  id: number;
  topicCode: string | null;
  title: string;
  course: string | null;
  status: string;
  isPicked: boolean;
  groupName: string | null;
  projectTeamId: string | null;
  progress: number | null;
}

interface SupervisorStats {
  supervisedStudentCount: number;
  supervisedGroupCount: number;
  myTopicsTotal: number;
  myTopicsApproved: number;
  myTopicsPending: number;
  myTopicsPicked: number;
  myTopicsAvailable: number;
  mcaSuggestionsPending: number;
  gradedProjects: number;
  pendingEvaluations: number;
  averageProgress: number;
  averageScore: number;
  githubLinkedCount: number;
  mentoredStudents: MentoredStudentRow[];
  myTopics: SupervisorTopicSummary[];
}

interface StudentDashboardStats {
  hasProject: boolean;
  progress: number;
  projectStatus: string | null;
  latestScore: number | null;
  latestFeedback: string | null;
  assessmentsCount: number;
  milestonesTotal: number;
  milestonesCompleted: number;
  availableCourseTopics: number;
  githubConfigured: boolean;
  team: {
    id: number;
    name: string;
    projectTeamId: string | null;
    membershipStatus: string;
    maxSize: number;
    memberCount: number;
    members: {
      id: number;
      firstName: string;
      lastName: string;
      enrollmentNumber: string | null;
      githubUsername: string | null;
      githubProfileUrl: string | null;
      githubRepoUrl: string | null;
    }[];
  } | null;
}

interface DashboardStats {
  totalProjects: number;
  approvedTopics: number;
  pendingTopics: number;
  unassignedStudents: number;
  averageProgress: number;
  projectPhases: {
    topicSelection: number;
    research: number;
    implementation: number;
    testing: number;
  };
  departmentStats: Record<string, {
    progress: number;
    studentCount: number;
    projectCount: number;
  }>;
  overview?: AdminCoordinatorOverview;
  supervisorStats?: SupervisorStats;
  studentStats?: StudentDashboardStats;
}

interface PendingTopic extends ProjectTopic {
  submittedBy?: User;
}

export default function Dashboard() {
  const [, setLocation] = useLocation();
  const { user } = useAuth();
  const { toast } = useToast();
  const [selectedTopic, setSelectedTopic] = useState<PendingTopic | null>(null);
  const [isTopicModalOpen, setIsTopicModalOpen] = useState(false);
  const [feedback, setFeedback] = useState("");

  // State for enrollment conflict resolution
  const [isConflictModalOpen, setIsConflictModalOpen] = useState(false);
  const [resolvingStudentId, setResolvingStudentId] = useState<number | null>(null);
  const [newEnrollmentInputs, setNewEnrollmentInputs] = useState<Record<number, string>>({});

  const { courseFilter, getCourseQuery } = useCourseFilter();

  const { data: stats, isLoading: isLoadingStats } = useQuery<DashboardStats>({
    queryKey: [`/api/stats${getCourseQuery() ? `?${getCourseQuery()}` : ''}`],
    enabled: !!user,
    refetchInterval: 30000 // Refresh every 30 seconds
  });

  // Query for student enrollment conflicts (Admin and Coordinator only)
  const { data: conflictData } = useQuery<{ conflicts: IEnrollmentConflict[], count: number }>({
    queryKey: ["/api/admin/enrollment-conflicts"],
    enabled: !!user && (user.role === UserRole.COORDINATOR || user.role === UserRole.ADMIN),
    refetchInterval: 15000 // Refresh every 15 seconds
  });
  const conflicts = conflictData?.conflicts || [];

  // Query for supervisor allotment conflicts (Admin and Coordinator only)
  const [isSupervisorConflictModalOpen, setIsSupervisorConflictModalOpen] = useState(false);
  const { data: supervisorConflictData } = useQuery<{ conflicts: ISupervisorConflict[], count: number }>({
    queryKey: ["/api/admin/supervisor-conflicts"],
    enabled: !!user && (user.role === UserRole.COORDINATOR || user.role === UserRole.ADMIN),
    refetchInterval: 15000,
  });
  const supervisorConflicts = supervisorConflictData?.conflicts || [];

  const resolveConflictMutation = useMutation({
    mutationFn: async ({ userId, newEnrollmentNumber }: { userId: number, newEnrollmentNumber: string }) => {
      const res = await apiRequest("POST", "/api/admin/resolve-enrollment-conflict", {
        userId,
        newEnrollmentNumber
      });
      return await res.json();
    },
    onSuccess: (data) => {
      toast({
        title: "Conflict Resolved",
        description: data.message || "Enrollment number updated successfully.",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/enrollment-conflicts"] });
      queryClient.invalidateQueries({ queryKey: ["/api/stats"] });
      queryClient.invalidateQueries({ queryKey: ["/api/users"] });
      setResolvingStudentId(null);
    },
    onError: (error: Error) => {
      toast({
        title: "Failed to resolve conflict",
        description: error.message,
        variant: "destructive",
      });
      setResolvingStudentId(null);
    }
  });

  const { data: pendingTopics = [], isLoading: isLoadingTopics } = useQuery<PendingTopic[]>({
    queryKey: [`/api/topics/pending${getCourseQuery() ? `?${getCourseQuery()}` : ''}`],
    enabled: !!user && (user.role === UserRole.COORDINATOR || user.role === UserRole.ADMIN),
    refetchInterval: 30000,
  });

  const { data: activities = [], isLoading: isLoadingActivities } = useQuery<{
    id: string;
    type: string;
    message: string;
    timestamp: string;
  }[]>({
    queryKey: [`/api/activities${getCourseQuery() ? `?${getCourseQuery()}` : ''}`],
    enabled: !!user,
    refetchInterval: 30000,
  });

  const handleTopicAction = async (topicId: number, action: 'approve' | 'reject') => {
    try {
      await apiRequest("POST", `/api/topics/${topicId}/${action}`, { feedback });
      toast({
        title: `Topic ${action === 'approve' ? 'approved' : 'rejected'} successfully`,
        description: `The project topic has been ${action === 'approve' ? 'approved' : 'rejected'}.`,
      });
      queryClient.invalidateQueries({
        predicate: (query) => {
          const key = String(query.queryKey[0] || "");
          return key.startsWith("/api/topics/pending") || key.startsWith("/api/stats") || key.startsWith("/api/activities");
        }
      });
      setIsTopicModalOpen(false);
      setSelectedTopic(null);
      setFeedback("");
    } catch (error) {
      toast({
        title: `Failed to ${action} topic`,
        description: error instanceof Error ? error.message : "An unknown error occurred",
        variant: "destructive",
      });
    }
  };

  const openTopicModal = (topic: PendingTopic) => {
    setSelectedTopic(topic);
    setIsTopicModalOpen(true);
  };




  const { data: myProjects = [], isLoading: isLoadingMyProjects } = useQuery<any[]>({
    queryKey: ["/api/projects/my"],
    enabled: !!user && user.role === UserRole.STUDENT,
    refetchOnWindowFocus: true,
    staleTime: 2000,
  });

  const { data: userGroup } = useQuery<any>({
    queryKey: ["/api/student-groups/my-group"],
    enabled: !!user && user.role === UserRole.STUDENT,
    refetchOnWindowFocus: true,
    staleTime: 2000,
  });

  const renderHeroHeader = ({
    statusLabel,
    firstNameDisplay,
    subtitle,
    badges,
    actions,
  }: {
    statusLabel: string;
    firstNameDisplay: string;
    subtitle: string;
    badges?: React.ReactNode;
    actions?: React.ReactNode;
  }) => (
    <div className="relative mb-8 overflow-hidden rounded-[28px] md:rounded-[48px] bg-md-surface-container shadow-lg p-6 md:p-10 animate-md-in">
      {/* Decorative organic Material You blur shapes */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-24 -right-24 h-72 w-72 rounded-full bg-md-primary/20 blur-3xl mix-blend-multiply dark:mix-blend-normal" />
        <div className="absolute -bottom-24 left-1/4 h-64 w-64 rounded-[100px] rounded-tr-[20px] bg-md-tertiary/20 blur-3xl mix-blend-multiply dark:mix-blend-normal" />
        <div className="absolute inset-0 md-aura-wash opacity-80" />
      </div>

      <div className="relative z-10 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div className="min-w-0 space-y-3">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="inline-flex items-center gap-2 rounded-full bg-md-secondary-container px-3.5 py-1 text-xs font-medium tracking-[0.01em] text-md-on-secondary-container">
              <span className="h-2 w-2 rounded-full bg-md-tertiary animate-pulse" aria-hidden="true" />
              {statusLabel}
            </span>
            {badges}
          </div>
          <h1 className="text-3xl md:text-5xl font-medium tracking-[-0.01em] leading-[1.2] text-md-on-surface">
            Welcome back,{" "}
            <span className="text-md-primary">
              {firstNameDisplay}!
            </span>
          </h1>
          <p className="text-base md:text-lg text-md-on-surface-variant max-w-2xl leading-relaxed">
            {subtitle}
          </p>
        </div>
        {actions && (
          <div className="flex items-center gap-3 flex-wrap shrink-0">
            {actions}
          </div>
        )}
      </div>
    </div>
  );

  const renderPhaseBarChart = () => {
    const phases = stats?.projectPhases ?? {
      topicSelection: 0,
      research: 0,
      implementation: 0,
      testing: 0,
    };
    const items = [
      {
        key: "topicSelection",
        label: "Topic",
        fullLabel: "Topic Selection",
        value: Math.max(0, Math.min(100, Math.round(phases.topicSelection || 0))),
        barClass:
          "bg-md-primary shadow-sm",
        dotClass: "bg-md-primary",
      },
      {
        key: "research",
        label: "Research",
        fullLabel: "Research",
        value: Math.max(0, Math.min(100, Math.round(phases.research || 0))),
        barClass:
          "bg-md-tertiary shadow-sm",
        dotClass: "bg-md-tertiary",
      },
      {
        key: "implementation",
        label: "Build",
        fullLabel: "Implementation",
        value: Math.max(0, Math.min(100, Math.round(phases.implementation || 0))),
        barClass:
          "bg-gradient-to-t from-md-primary to-md-tertiary shadow-sm",
        dotClass: "bg-md-primary",
      },
      {
        key: "testing",
        label: "Testing",
        fullLabel: "Testing",
        value: Math.max(0, Math.min(100, Math.round(phases.testing || 0))),
        barClass:
          "bg-md-primary/70 shadow-sm",
        dotClass: "bg-md-primary/70",
      },
    ];

    return (
      <div className="rounded-3xl bg-md-surface-container-low shadow-inner p-5">
        <div className="flex items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-md-primary" aria-hidden="true" />
            <span className="text-[11px] font-semibold uppercase tracking-wider text-md-on-surface-variant">
              Phase Velocity Matrix
            </span>
          </div>
          <span className="rounded-full bg-md-secondary-container px-2.5 py-0.5 text-[11px] font-semibold text-md-primary tabular-nums">
            Avg {Math.round(stats?.averageProgress ?? 0)}%
          </span>
        </div>

        <div className="relative h-36 grid grid-cols-4 gap-3 sm:gap-5 items-end pt-6 pb-1">
          <div className="pointer-events-none absolute inset-x-0 top-6 border-t border-dashed border-md-outline-variant/50" />
          <div className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-dashed border-md-outline-variant/50" />
          <div className="pointer-events-none absolute inset-x-0 bottom-1 border-t border-md-outline-variant/50" />

          {items.map((item) => (
            <div
              key={item.key}
              className="group relative z-10 flex h-full flex-col items-center justify-end gap-2"
              title={`${item.fullLabel}: ${item.value}%`}
            >
              <span className="text-xs font-bold tabular-nums text-md-on-surface transition-colors group-hover:text-md-primary">
                {item.value}%
              </span>
              <div className="flex h-full w-full max-w-[44px] items-end rounded-full bg-md-surface-container shadow-inner p-1.5">
                <div
                  className={`w-full rounded-full transition-all duration-500 ease-md motion-reduce:transition-none ${item.barClass}`}
                  style={{ height: `${item.value > 0 ? Math.max(item.value, 10) : 6}%` }}
                />
              </div>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-4 gap-3 sm:gap-5 mt-3 text-center">
          {items.map((item) => (
            <div key={item.key} className="flex items-center justify-center gap-1.5 min-w-0">
              <span className={`h-2 w-2 rounded-full shrink-0 ${item.dotClass}`} aria-hidden="true" />
              <span className="text-[11px] font-medium text-md-on-surface-variant truncate">
                {item.label}
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  };

  const renderRecentActivityCard = (title: string, emptyText: string) => (
    <Card className="border-0">
      <CardHeader className="pb-4 border-b border-md-outline-variant/50 flex flex-row items-center justify-between space-y-0 gap-2">
        <CardTitle className="text-base md:text-lg font-bold text-md-on-surface flex items-center gap-2.5">
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-2xl bg-md-surface-container-low text-md-primary">
            <Bell className="w-4 h-4" />
          </span>
          {title}
        </CardTitle>
        <Badge
          variant="outline"
          className="rounded-full border-0 bg-md-surface-container-low px-3 py-1 text-[11px] font-medium text-md-tertiary shrink-0 inline-flex items-center gap-1.5"
        >
          <span className="h-1.5 w-1.5 rounded-full bg-md-tertiary animate-pulse" aria-hidden="true" />
          Live · 30s
        </Badge>
      </CardHeader>
      <CardContent className="p-6">
        {isLoadingActivities ? (
          <div className="space-y-4">
            {Array(4).fill(0).map((_, i) => (
              <div key={i} className="flex items-start space-x-3">
                <Skeleton className="h-9 w-9 rounded-2xl shrink-0" />
                <div className="space-y-2 flex-1">
                  <Skeleton className="h-4 w-3/4 rounded-xl" />
                  <Skeleton className="h-3 w-1/3 rounded-xl" />
                </div>
              </div>
            ))}
          </div>
        ) : activities.length > 0 ? (
          <div className="space-y-4 max-h-80 overflow-y-auto pr-1">
            {activities.map((activity) => (
              <ActivityItem
                key={activity.id}
                icon={getActivityIcon(activity.type)}
                iconBgColor={getActivityIconBgColor(activity.type)}
                message={activity.message}
                timestamp={activity.timestamp}
              />
            ))}
          </div>
        ) : (
          <p className="text-xs font-medium text-md-on-surface-variant text-center py-8">
            {emptyText}
          </p>
        )}
      </CardContent>
    </Card>
  );

  const renderStatsSkeleton = () => (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-6 mb-8">
      {Array(4).fill(0).map((_, i) => (
        <Card key={i} className="p-6 rounded-3xl border-0">
          <Skeleton className="h-3 w-28 mb-3 rounded-full" />
          <Skeleton className="h-8 w-20 mb-3 rounded-xl" />
          <Skeleton className="h-3 w-36 rounded-full" />
        </Card>
      ))}
    </div>
  );

  const renderConflictBanners = () => (
    <>
      {conflicts.length > 0 && (
        <Card
          className="mb-8 border-0 animate-md-in"
          style={{ animationDelay: "60ms", animationFillMode: "both" }}
        >
          <CardHeader className="pb-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="h-11 w-11 rounded-2xl bg-md-surface-container-low flex items-center justify-center text-amber-500 shrink-0">
                  <AlertTriangle className="h-5 w-5 animate-pulse" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <CardTitle className="text-lg font-bold text-md-on-surface">
                      Enrolment Conflict Detected
                    </CardTitle>
                    <span className="bg-md-error text-md-on-error text-[10px] font-semibold px-2.5 py-0.5 rounded-full">
                      {conflicts.length} {conflicts.length === 1 ? "Conflict" : "Conflicts"}
                    </span>
                  </div>
                  <CardDescription className="text-md-on-surface-variant mt-0.5">
                    The system detected multiple students sharing the same enrolment number. Please resolve the conflict by changing their enrolment number.
                  </CardDescription>
                </div>
              </div>
              <Button
                variant="destructive"
                className="shrink-0 rounded-full font-semibold"
                onClick={() => setIsConflictModalOpen(true)}
              >
                <AlertCircle className="w-4 h-4 mr-2" />
                Resolve Enrolment Conflict
              </Button>
            </div>
          </CardHeader>
          <CardContent className="pt-0">
            <div className="bg-md-surface-container-low border-0 rounded-2xl p-4 divide-y divide-md-outline-variant/40">
              {conflicts.map((conflict) => (
                <div key={conflict.enrollmentNumber} className="py-2.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-semibold bg-md-secondary-container text-amber-600 dark:text-amber-400 px-2.5 py-0.5 rounded-full text-[11px]">
                      {conflict.enrollmentNumber}
                    </span>
                    <span className="text-md-on-surface-variant text-xs">shared by:</span>
                    <span className="font-medium text-md-on-surface text-xs">
                      {conflict.students.map(s => `${s.firstName} ${s.lastName} (${s.projectTeamId ? `Team ${s.projectTeamId}` : (s.groupName || 'No Team')})`).join(" & ")}
                    </span>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    className="rounded-full text-xs h-8 self-start sm:self-auto text-amber-600 dark:text-amber-400"
                    onClick={() => setIsConflictModalOpen(true)}
                  >
                    Change Enrolment
                  </Button>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {supervisorConflicts.length > 0 && (
        <Card
          className="mb-8 border-0 animate-md-in"
          style={{ animationDelay: "90ms", animationFillMode: "both" }}
        >
          <CardHeader className="pb-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="h-11 w-11 rounded-2xl bg-md-surface-container-low flex items-center justify-center text-md-primary shrink-0">
                  <ShieldAlert className="h-5 w-5 animate-pulse" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <CardTitle className="text-lg font-bold text-md-on-surface">
                      Supervisor Allotment Conflict Detected
                    </CardTitle>
                    <span className="bg-md-primary text-md-on-primary text-[10px] font-semibold px-2.5 py-0.5 rounded-full">
                      {supervisorConflicts.length} {supervisorConflicts.length === 1 ? "Conflict" : "Conflicts"}
                    </span>
                  </div>
                  <CardDescription className="text-md-on-surface-variant mt-0.5">
                    The system detected {supervisorConflicts.length} team(s) where the allotted supervisor differs from the project topic proposer. Reconcile with <strong>Option 1 (Copy Project)</strong> or <strong>Option 2 (Migrate Project)</strong>.
                  </CardDescription>
                </div>
              </div>
              <Button
                className="shrink-0 rounded-full font-semibold"
                onClick={() => setIsSupervisorConflictModalOpen(true)}
              >
                <AlertCircle className="w-4 h-4 mr-2" />
                Resolve Supervisor Conflicts
              </Button>
            </div>
          </CardHeader>
          <CardContent className="pt-0">
            <div className="bg-md-surface-container-low border-0 rounded-2xl p-4 divide-y divide-md-outline-variant/40">
              {supervisorConflicts.slice(0, 3).map((conflict) => (
                <div key={conflict.groupId} className="py-2.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-md-on-surface text-xs">
                      {conflict.groupName} ({conflict.projectTeamId || conflict.course})
                    </span>
                    <span className="text-md-on-surface-variant text-xs">•</span>
                    <span className="font-mono text-[10px] font-semibold bg-md-secondary-container px-2.5 py-0.5 rounded-full text-md-primary">
                      {conflict.topicCode || `TOPIC-${conflict.topicId}`}
                    </span>
                    <span className="text-xs text-md-on-surface font-medium truncate max-w-[200px]" title={conflict.topicTitle}>
                      "{conflict.topicTitle}"
                    </span>
                    <span className="text-xs text-md-on-surface-variant">
                      (Old: <strong className="text-md-on-surface">{conflict.oldSupervisor.name}</strong> ➔ New: <strong className="text-md-tertiary">{conflict.newSupervisor.name}</strong>)
                    </span>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    className="rounded-full text-xs h-8 self-start sm:self-auto text-md-primary"
                    onClick={() => setIsSupervisorConflictModalOpen(true)}
                  >
                    Resolve
                  </Button>
                </div>
              ))}
              {supervisorConflicts.length > 3 && (
                <div className="pt-2 text-center">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="rounded-full text-xs text-md-primary h-8"
                    onClick={() => setIsSupervisorConflictModalOpen(true)}
                  >
                    View all {supervisorConflicts.length} supervisor conflicts →
                  </Button>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      )}
    </>
  );

  const renderContent = () => {
    if (!user) return null;

    if (user.role === UserRole.STUDENT) {
      const project = myProjects[0];
      const supervisor = project?.supervisor || userGroup?.supervisor || project?.topic?.submittedBy;
      const sStats = stats?.studentStats;
      const progressPct = sStats?.progress ?? project?.progress ?? 0;
      const team = sStats?.team;
      const studentGithub = (user as any).githubUsername;

      return (
        <>
          {/* Student Header */}
          {renderHeroHeader({
            statusLabel: "Student Workspace · Live",
            firstNameDisplay: user.firstName,
            subtitle: "Track your academic project milestones, faculty mentorship, team GitHub details, and evaluations.",
            badges: (
              <>
                {(user as any).course && (
                  <Badge
                    variant="outline"
                    className="rounded-full border-0 bg-md-secondary-container px-3 py-1 text-xs font-semibold text-md-primary"
                  >
                    {(user as any).course} Student
                  </Badge>
                )}
                {(user as any).enrollmentNumber && (
                  <Badge
                    variant="secondary"
                    className="rounded-full border-0 bg-md-surface-container-low px-3 py-1 font-mono text-[11px] font-medium text-md-on-surface"
                  >
                    {(user as any).enrollmentNumber}
                  </Badge>
                )}
              </>
            ),
            actions: (
              <>
                <GitHubBadge
                  githubUsername={studentGithub}
                  githubProfileUrl={(user as any).githubProfileUrl}
                  githubRepoUrl={(user as any).githubRepoUrl}
                  showRepo
                  showMissing
                />
                <Link href="/settings">
                  <Button variant="outline" size="sm" className="rounded-full px-4 h-10 text-xs font-semibold">
                    {studentGithub ? "Edit GitHub" : "Link GitHub"}
                  </Button>
                </Link>
              </>
            ),
          })}

          {/* Student KPI Summary Cards */}
          {isLoadingStats ? renderStatsSkeleton() : (
            <div
              className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-6 mb-8 animate-md-in"
              style={{ animationDelay: "60ms", animationFillMode: "both" }}
            >
              <StatsCard
                title="Project Progress"
                value={`${progressPct}%`}
                icon={<BarChart3 className="w-6 h-6 text-md-primary" />}
                iconBgColor="bg-transparent"
                borderColor="primary"
                change={{
                  value: sStats?.milestonesTotal ? `${sStats.milestonesCompleted}/${sStats.milestonesTotal}` : (project ? "Active" : "Not allotted"),
                  label: sStats?.milestonesTotal ? "milestones done" : (project ? "progress tracker" : "pick a topic"),
                  positive: progressPct >= 50 || Boolean(project),
                }}
                onClick={() => setLocation(project ? "/projects" : "/student-topics")}
              />
              <StatsCard
                title="Evaluation Score"
                value={sStats?.latestScore !== null && sStats?.latestScore !== undefined ? `${sStats.latestScore}/100` : "Pending"}
                icon={<Award className="w-6 h-6 text-md-tertiary" />}
                iconBgColor="bg-transparent"
                borderColor="secondary"
                change={{
                  value: sStats?.assessmentsCount ? `${sStats.assessmentsCount}` : "Awaiting",
                  label: sStats?.assessmentsCount ? "assessment(s) recorded" : "supervisor evaluation",
                  positive: sStats?.latestScore !== null && sStats?.latestScore !== undefined,
                }}
                onClick={() => setLocation("/projects")}
              />
              <StatsCard
                title="Project Team"
                value={team ? `${team.memberCount}/${team.maxSize}` : "No Team"}
                icon={<Users className="w-6 h-6 text-md-primary" />}
                iconBgColor="bg-transparent"
                borderColor="accent"
                change={{
                  value: team?.projectTeamId || team?.name || `${sStats?.availableCourseTopics ?? 0}`,
                  label: team ? "team members" : "open topics in course",
                  positive: Boolean(team),
                }}
                onClick={() => setLocation("/student-groups")}
              />
              <StatsCard
                title="GitHub Profile"
                value={studentGithub ? `@${studentGithub}` : "Missing"}
                icon={<FolderGit2 className={`w-6 h-6 ${studentGithub ? "text-md-tertiary" : "text-md-error"}`} />}
                iconBgColor="bg-transparent"
                borderColor={studentGithub ? "secondary" : "destructive"}
                change={{
                  value: (user as any).githubRepoUrl ? "Repository linked" : (studentGithub ? "Profile active" : "Action required"),
                  label: studentGithub ? "visible to faculty" : "submit in settings",
                  positive: Boolean(studentGithub),
                }}
                onClick={() => setLocation("/settings")}
              />
            </div>
          )}

          {/* Student Primary Project + Mentor Cards */}
          <div
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-8 animate-md-in"
            style={{ animationDelay: "120ms", animationFillMode: "both" }}
          >
            {isLoadingMyProjects ? (
              <Skeleton className="h-48 col-span-full rounded-3xl" />
            ) : project ? (
              <>
                <Card className="col-span-1 md:col-span-2 border-0">
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2 flex-wrap">
                        {project.topic?.topicCode && (
                          <span className="inline-flex items-center px-3 py-1 rounded-full font-mono text-[11px] font-bold bg-md-surface-container-low text-md-primary">
                            {project.topic.topicCode}
                          </span>
                        )}
                        {project.topic?.course && (
                          <Badge
                            variant="outline"
                            className="rounded-full border-0 bg-md-secondary-container px-3 py-1 text-[11px] font-medium text-md-on-surface-variant"
                          >
                            {project.topic.course}
                          </Badge>
                        )}
                      </div>
                      <Link href="/projects">
                        <Button size="sm" variant="outline" className="rounded-full h-9 px-4 text-xs font-semibold">
                          Open Project Workspace
                          <ArrowRight className="w-3.5 h-3.5 ml-1.5" />
                        </Button>
                      </Link>
                    </div>
                    <CardTitle className="text-xl md:text-2xl font-bold text-md-on-surface mt-3">{project.topic?.title}</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <p className="text-md-on-surface-variant line-clamp-3 text-sm leading-relaxed">{project.topic?.description}</p>
                    <div className="rounded-2xl bg-md-surface-container-low border-0 p-4 space-y-2.5">
                      <div className="flex justify-between items-center">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-md-on-surface-variant">Completion Progress</span>
                        <span className="text-xs font-bold tabular-nums text-md-primary">{progressPct}%</span>
                      </div>
                      <Progress
                        value={progressPct}
                        className="h-3 rounded-full bg-md-surface-container-low shadow-inner [&>div]:bg-gradient-to-r [&>div]:from-md-primary [&>div]:to-md-tertiary [&>div]:rounded-full"
                      />
                    </div>
                    <div className="flex flex-wrap gap-3 text-xs">
                      <div className="inline-flex items-center gap-2 rounded-full bg-md-secondary-container px-3.5 py-1.5 border-0">
                        <Clock className="w-3.5 h-3.5 text-md-tertiary" />
                        <span className="text-md-on-surface-variant">Status:</span>
                        <span className="capitalize font-semibold text-md-on-surface">{project.status?.replace('_', ' ')}</span>
                      </div>
                      {project.topic?.technology && (
                        <div className="inline-flex items-center gap-2 rounded-full bg-md-secondary-container px-3.5 py-1.5 border-0">
                          <FileText className="w-3.5 h-3.5 text-md-primary" />
                          <span className="font-medium text-md-on-surface">{project.topic.technology}</span>
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>

                <Card className="border-0">
                  <CardHeader className="pb-4 border-b border-md-outline-variant/50">
                    <CardTitle className="text-lg font-bold text-md-on-surface flex items-center gap-2.5">
                      <span className="inline-flex h-9 w-9 items-center justify-center rounded-2xl bg-md-surface-container-low text-md-tertiary">
                        <GraduationCap className="w-4 h-4" />
                      </span>
                      Assigned Mentor
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="pt-5">
                    {supervisor ? (
                      <div className="flex items-start gap-4">
                        <div className="w-12 h-12 rounded-2xl bg-md-surface-container-low text-md-primary flex items-center justify-center font-medium text-lg shrink-0">
                          {supervisor.firstName?.[0]}{supervisor.lastName?.[0]}
                        </div>
                        <div className="min-w-0 space-y-1">
                          <p className="font-semibold text-md-on-surface truncate">
                            {supervisor.prefix ? `${supervisor.prefix} ` : ""}{supervisor.firstName} {supervisor.lastName}
                          </p>
                          {supervisor.designation && (
                            <p className="text-[11px] font-semibold text-md-primary truncate">{supervisor.designation}</p>
                          )}
                          {supervisor.department && (
                            <p className="text-xs text-md-on-surface-variant truncate">{supervisor.department}</p>
                          )}
                          {supervisor.email && (
                            <p className="font-mono text-[11px] text-md-on-surface-variant truncate">{supervisor.email}</p>
                          )}
                        </div>
                      </div>
                    ) : (
                      <p className="text-sm text-md-on-surface-variant italic">No supervisor assigned yet</p>
                    )}
                    {sStats?.latestFeedback && (
                      <div className="mt-5 pt-4 border-t border-md-outline-variant/50">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-md-on-surface-variant mb-2">Latest Mentor Feedback</p>
                        <p className="text-xs text-md-on-surface rounded-2xl p-3.5 bg-md-surface-container-low border-0 leading-relaxed">
                          "{sStats.latestFeedback}"
                        </p>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </>
            ) : (
              <Card className="col-span-full p-10 text-center border-0">
                <div className="flex flex-col items-center gap-3">
                  <div className="h-14 w-14 rounded-2xl bg-md-surface-container-low flex items-center justify-center">
                    <AlertTriangle className="w-6 h-6 text-amber-500" />
                  </div>
                  <h3 className="text-xl font-bold text-md-on-surface">No Project Selected</h3>
                  <p className="text-sm text-md-on-surface-variant">
                    There are currently <strong className="font-semibold text-md-primary">{sStats?.availableCourseTopics ?? 0}</strong> approved topics available in your course.
                  </p>
                  <div className="flex gap-3 mt-2">
                    <Link href="/student-topics">
                      <Button className="rounded-full px-5">Browse Topics</Button>
                    </Link>
                    <Link href="/student-groups">
                      <Button variant="outline" className="rounded-full px-5">Manage Team</Button>
                    </Link>
                  </div>
                </div>
              </Card>
            )}
          </div>

          {/* Student Bottom Widgets: Team GitHub Roster + Course Activity */}
          <div
            className="grid grid-cols-1 lg:grid-cols-2 gap-6 animate-md-in"
            style={{ animationDelay: "180ms", animationFillMode: "both" }}
          >
            <Card className="border-0">
              <CardHeader className="pb-4 border-b border-md-outline-variant/50 flex flex-row items-center justify-between space-y-0 gap-2">
                <div>
                  <CardTitle className="text-base md:text-lg font-bold text-md-on-surface flex items-center gap-2.5">
                    <span className="inline-flex h-9 w-9 items-center justify-center rounded-2xl bg-md-surface-container-low text-md-primary">
                      <Users className="w-4 h-4" />
                    </span>
                    My Project Team & GitHub Roster
                  </CardTitle>
                  <CardDescription className="text-xs text-md-on-surface-variant mt-1">
                    {team ? `${team.name}${team.projectTeamId ? ` · ${team.projectTeamId}` : ""}` : "Create or accept a team invite to collaborate"}
                  </CardDescription>
                </div>
                <Link href="/student-groups">
                  <Button variant="outline" size="sm" className="rounded-full h-9 px-4 text-xs font-semibold shrink-0">
                    {team ? "Open Team" : "Join Team"}
                  </Button>
                </Link>
              </CardHeader>
              <CardContent className="p-6">
                {team && team.members.length > 0 ? (
                  <div className="space-y-3">
                    {team.members.map((member) => (
                      <div
                        key={member.id}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-4 rounded-2xl bg-md-surface-container-low border-0 transition-all duration-300 ease-md hover:bg-md-primary/5 hover:shadow-sm"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-md-on-surface truncate flex items-center gap-2">
                            <span>{member.firstName} {member.lastName}</span>
                            {member.id === user.id && (
                              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-md-primary text-md-on-primary">
                                You
                              </span>
                            )}
                          </p>
                          {member.enrollmentNumber && (
                            <p className="font-mono text-[11px] text-md-on-surface-variant mt-0.5">{member.enrollmentNumber}</p>
                          )}
                        </div>
                        <GitHubBadge
                          githubUsername={member.githubUsername}
                          githubProfileUrl={member.githubProfileUrl}
                          githubRepoUrl={member.githubRepoUrl}
                          showRepo
                          showMissing
                        />
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs font-medium text-md-on-surface-variant text-center py-8">
                    No team members yet. Visit Project Groups to create or join a team.
                  </p>
                )}
              </CardContent>
            </Card>

            {renderRecentActivityCard("Department & Evaluation Activity", "No recent course activity recorded yet.")}
          </div>
        </>
      );
    }

    if (user.role === UserRole.SUPERVISOR) {
      const sup = stats?.supervisorStats;
      const mentored = sup?.mentoredStudents || [];
      const myTopics = sup?.myTopics || [];

      return (
        <>
          {/* Faculty Supervisor Header */}
          {renderHeroHeader({
            statusLabel: "Faculty Mentor · Live",
            firstNameDisplay: `${user.prefix ? `${user.prefix} ` : ""}${user.firstName}`,
            subtitle: "Monitor your mentored student teams, review GitHub repositories, and complete pending evaluations.",
            badges: (
              <Badge
                variant="outline"
                className="rounded-full border-0 bg-md-secondary-container px-3 py-1 text-xs font-semibold text-md-tertiary"
              >
                Faculty Mentor Portal
              </Badge>
            ),
            actions: (
              <>
                <Link href="/supervisor-evaluations">
                  <Button variant="outline" className="rounded-full px-5 h-10 text-sm font-semibold">
                    <Award className="w-4 h-4 mr-2 text-md-primary" />
                    Evaluate Students
                  </Button>
                </Link>
                <Button
                  className="rounded-full px-5 h-10 text-sm font-semibold"
                  onClick={() => setLocation("/topics?action=submit")}
                >
                  Submit New Topic
                </Button>
              </>
            ),
          })}

          {/* MCA Suggestions Notice */}
          {(sup?.mcaSuggestionsPending ?? 0) > 0 && (
            <Card
              className="mb-8 border-0 animate-md-in"
              style={{ animationDelay: "50ms", animationFillMode: "both" }}
            >
              <CardContent className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3.5">
                  <div className="h-10 w-10 rounded-2xl bg-md-surface-container-low flex items-center justify-center shrink-0">
                    <AlertCircle className="w-5 h-5 text-amber-500" />
                  </div>
                  <p className="text-sm font-medium text-md-on-surface">
                    You have <strong className="font-bold text-md-primary">{sup?.mcaSuggestionsPending}</strong> MCA student-proposed topic suggestion(s) awaiting your endorsement.
                  </p>
                </div>
                <Link href="/topics">
                  <Button size="sm" variant="outline" className="rounded-full px-4 h-9 text-xs font-semibold text-amber-600 dark:text-amber-400">
                    Review Suggestions
                    <ArrowRight className="w-3.5 h-3.5 ml-1.5" />
                  </Button>
                </Link>
              </CardContent>
            </Card>
          )}

          {/* Faculty KPI Cards */}
          {isLoadingStats ? renderStatsSkeleton() : (
            <div
              className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-6 mb-8 animate-md-in"
              style={{ animationDelay: "80ms", animationFillMode: "both" }}
            >
              <StatsCard
                title="Supervised Students"
                value={sup?.supervisedStudentCount ?? 0}
                icon={<Users className="w-6 h-6 text-md-primary" />}
                iconBgColor="bg-transparent"
                borderColor="primary"
                change={{
                  value: `${sup?.supervisedGroupCount ?? 0}`,
                  label: "mentored team(s)",
                  positive: true,
                }}
                onClick={() => setLocation("/projects")}
              />
              <StatsCard
                title="Topic Portfolio"
                value={`${sup?.myTopicsPicked ?? 0}/${sup?.myTopicsTotal ?? 0}`}
                icon={<BookOpen className="w-6 h-6 text-md-tertiary" />}
                iconBgColor="bg-transparent"
                borderColor="secondary"
                change={{
                  value: `${sup?.myTopicsAvailable ?? 0} available`,
                  label: `${sup?.myTopicsPending ?? 0} pending`,
                  positive: (sup?.myTopicsPending ?? 0) === 0,
                }}
                onClick={() => setLocation("/topics")}
              />
              <StatsCard
                title="Pending Evaluations"
                value={sup?.pendingEvaluations ?? 0}
                icon={<Award className={`w-6 h-6 ${(sup?.pendingEvaluations ?? 0) > 0 ? "text-md-error" : "text-md-tertiary"}`} />}
                iconBgColor="bg-transparent"
                borderColor={(sup?.pendingEvaluations ?? 0) > 0 ? "destructive" : "secondary"}
                change={{
                  value: `${sup?.gradedProjects ?? 0} graded`,
                  label: sup?.gradedProjects ? `Avg ${sup.averageScore}/100` : "no grades yet",
                  positive: (sup?.pendingEvaluations ?? 0) === 0,
                }}
                onClick={() => setLocation("/supervisor-evaluations")}
              />
              <StatsCard
                title="Mentee Avg Progress"
                value={`${sup?.averageProgress ?? 0}%`}
                icon={<BarChart3 className="w-6 h-6 text-md-primary" />}
                iconBgColor="bg-transparent"
                borderColor="accent"
                change={{
                  value: `${sup?.githubLinkedCount ?? 0}/${sup?.supervisedStudentCount ?? 0}`,
                  label: "GitHub profiles linked",
                  positive: (sup?.githubLinkedCount ?? 0) > 0,
                }}
                onClick={() => setLocation("/projects")}
              />
            </div>
          )}

          {/* Faculty Main Table: Mentored Students & Evaluations */}
          <Card
            className="mb-8 border-0 animate-md-in"
            style={{ animationDelay: "140ms", animationFillMode: "both" }}
          >
            <CardHeader className="pb-4 border-b border-md-outline-variant/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <CardTitle className="text-lg font-bold text-md-on-surface">My Mentored Students & Live Progress</CardTitle>
                <CardDescription className="text-xs text-md-on-surface-variant mt-0.5">
                  Direct view of your supervised teams, GitHub profiles, progress percentage, and grading status.
                </CardDescription>
              </div>
              <Link href="/supervisor-evaluations">
                <Button size="sm" variant="outline" className="rounded-full h-9 px-4 text-xs font-semibold">
                  Open Grading Console
                  <ArrowRight className="w-3.5 h-3.5 ml-1.5" />
                </Button>
              </Link>
            </CardHeader>
            <CardContent className="p-6">
              {isLoadingStats ? (
                <Skeleton className="h-44 w-full rounded-2xl" />
              ) : mentored.length > 0 ? (
                <div className="overflow-x-auto rounded-2xl bg-md-surface-container-low border-0 p-2">
                  <Table>
                    <TableHeader>
                      <TableRow className="border-b border-md-outline-variant/50 hover:bg-transparent">
                        <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-md-on-surface-variant">Student</TableHead>
                        <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-md-on-surface-variant">Team & Topic</TableHead>
                        <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-md-on-surface-variant">GitHub Profile</TableHead>
                        <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-md-on-surface-variant">Progress</TableHead>
                        <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-md-on-surface-variant">Score</TableHead>
                        <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-md-on-surface-variant text-right">Action</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {mentored.slice(0, 8).map((s) => (
                        <TableRow key={s.projectId} className="border-b border-md-outline-variant/50 hover:bg-md-primary/5 last:border-0">
                          <TableCell>
                            <div>
                              <p className="font-semibold text-md-on-surface text-sm">{s.firstName} {s.lastName}</p>
                              <p className="font-mono text-[10px] text-md-on-surface-variant mt-0.5">{s.enrollmentNumber || s.email}</p>
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="max-w-[240px]">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {s.projectTeamId && (
                                  <Badge variant="outline" className="rounded-full border-0 bg-md-secondary-container px-2.5 py-0.5 text-[10px] font-semibold text-md-primary">
                                    {s.projectTeamId}
                                  </Badge>
                                )}
                                {s.topicCode && (
                                  <Badge variant="secondary" className="rounded-full border-0 bg-md-secondary-container px-2.5 py-0.5 text-[10px] font-semibold text-md-primary">
                                    {s.topicCode}
                                  </Badge>
                                )}
                              </div>
                              <p className="text-xs text-md-on-surface-variant truncate mt-1" title={s.topicTitle}>
                                {s.topicTitle}
                              </p>
                            </div>
                          </TableCell>
                          <TableCell>
                            <GitHubBadge
                              githubUsername={s.githubUsername}
                              githubProfileUrl={s.githubProfileUrl}
                              githubRepoUrl={s.githubRepoUrl}
                              showRepo
                              showMissing
                            />
                          </TableCell>
                          <TableCell className="min-w-[130px]">
                            <div className="flex items-center gap-2.5">
                              <Progress
                                value={s.progress}
                                className="h-2 flex-1 rounded-full bg-md-surface-container-low [&>div]:bg-gradient-to-r [&>div]:from-md-primary [&>div]:to-md-tertiary [&>div]:rounded-full"
                              />
                              <span className="text-[11px] font-bold tabular-nums text-md-on-surface w-9 text-right">{s.progress}%</span>
                            </div>
                          </TableCell>
                          <TableCell>
                            {s.score !== null ? (
                              <Badge className="rounded-full border-0 bg-md-secondary-container text-[10px] font-bold text-md-tertiary">
                                {s.score}/100
                              </Badge>
                            ) : (
                              <Badge variant="outline" className="rounded-full border-0 bg-md-surface-container-low text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                                Pending
                              </Badge>
                            )}
                          </TableCell>
                          <TableCell className="text-right">
                            <Button
                              size="sm"
                              variant="outline"
                              className="rounded-full h-8 px-3.5 text-xs font-semibold"
                              onClick={() => setLocation("/supervisor-evaluations")}
                            >
                              {s.score !== null ? "Update" : "Evaluate"}
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              ) : (
                <p className="text-xs font-medium text-md-on-surface-variant text-center py-8">
                  No supervised students allotted yet. Approved topics picked by teams will appear here automatically.
                </p>
              )}
            </CardContent>
          </Card>

          {/* Faculty Bottom Widgets: My Topics Snapshot (Picked First) + Scoped Activity */}
          <div
            className="grid grid-cols-1 lg:grid-cols-2 gap-6 animate-md-in"
            style={{ animationDelay: "200ms", animationFillMode: "both" }}
          >
            <Card className="border-0">
              <CardHeader className="pb-4 border-b border-md-outline-variant/50 flex flex-row items-center justify-between space-y-0">
                <CardTitle className="text-base md:text-lg font-bold text-md-on-surface flex items-center gap-2.5">
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-2xl bg-md-surface-container-low text-md-primary">
                    <FileText className="w-4 h-4" />
                  </span>
                  My Topics Snapshot
                </CardTitle>
                <Link href="/projects">
                  <Button variant="ghost" size="sm" className="rounded-full h-8 px-3 text-xs font-semibold text-md-primary">
                    View all
                    <ArrowRight className="w-3.5 h-3.5 ml-1" />
                  </Button>
                </Link>
              </CardHeader>
              <CardContent className="p-6">
                {myTopics.length > 0 ? (
                  <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
                    {myTopics.slice(0, 8).map((t) => (
                      <div
                        key={t.id}
                        className="flex items-center justify-between gap-3 p-4 rounded-2xl bg-md-surface-container-low border-0 transition-all duration-300 ease-md hover:bg-md-primary/5 hover:shadow-sm"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap mb-0.5">
                            {t.topicCode && (
                              <span className="font-mono text-[10px] font-bold text-md-primary">{t.topicCode}</span>
                            )}
                            {t.course && (
                              <Badge variant="outline" className="rounded-full border-0 bg-md-secondary-container px-2 py-0 text-[10px] font-medium text-md-on-surface-variant">
                                {t.course}
                              </Badge>
                            )}
                          </div>
                          <p className="text-sm font-semibold text-md-on-surface truncate">{t.title}</p>
                          {t.groupName && (
                            <p className="text-[11px] text-md-on-surface-variant mt-0.5">
                              Team: {t.groupName}{t.projectTeamId ? ` · ${t.projectTeamId}` : ""}
                            </p>
                          )}
                        </div>
                        {t.isPicked ? (
                          <Badge className="shrink-0 rounded-full border-0 bg-md-secondary-container text-[10px] font-bold text-md-tertiary">
                            Picked
                          </Badge>
                        ) : t.status === "approved" ? (
                          <Badge variant="outline" className="shrink-0 rounded-full border-0 bg-md-secondary-container text-[10px] font-bold text-md-primary">
                            Available
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="shrink-0 rounded-full border-0 bg-md-secondary-container text-[10px] font-bold text-amber-600 dark:text-amber-400">
                            Pending
                          </Badge>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs font-medium text-md-on-surface-variant text-center py-8">
                    You haven't submitted any topics yet.
                  </p>
                )}
              </CardContent>
            </Card>

            {renderRecentActivityCard("Recent Mentorship Activity", "No recent activity across your topics or mentored teams yet.")}
          </div>
        </>
      );
    }

    // Admin & Coordinator Views
    const isAdmin = user.role === UserRole.ADMIN;
    const overview = stats?.overview;
    const pendingTotalCount = (stats?.pendingTopics || 0) + (overview?.pendingSupervisorTopics || 0);

    return (
      <>
        {/* Header */}
        {renderHeroHeader({
          statusLabel: isAdmin ? "Admin Governance · Live" : "Coordinator Ops · Live",
          firstNameDisplay: user.firstName,
          subtitle: isAdmin
            ? "Live university-wide visibility into student cohorts, faculty participation, GitHub compliance, and project governance."
            : "Manage topic approvals, team-topic allocations, evaluation coverage, and cohort milestones in real time.",
          badges: (
            <>
              <Badge
                variant="outline"
                className="rounded-full border-0 bg-md-secondary-container px-3 py-1 text-xs font-semibold text-md-tertiary"
              >
                {isAdmin ? "University Administration" : "Project Coordination"}
              </Badge>
              {courseFilter !== "all" && (
                <Badge
                  variant="secondary"
                  className="rounded-full border-0 bg-md-primary text-md-on-primary px-3 py-1 text-xs font-semibold"
                >
                  {courseFilter} Filter Active
                </Badge>
              )}
            </>
          ),
          actions: isAdmin ? (
            <>
              <Link href="/system-management">
                <Button variant="outline" size="sm" className="rounded-full px-4 h-10 text-xs font-semibold">
                  <Settings className="w-3.5 h-3.5 mr-1.5" />
                  System Settings
                </Button>
              </Link>
              <Link href="/user-management">
                <Button size="sm" className="rounded-full px-4 h-10 text-xs font-semibold">
                  <Users className="w-3.5 h-3.5 mr-1.5" />
                  User Directory
                </Button>
              </Link>
            </>
          ) : (
            <>
              <Link href="/manage-project">
                <Button variant="outline" size="sm" className="rounded-full px-4 h-10 text-xs font-semibold">
                  <Users className="w-3.5 h-3.5 mr-1.5" />
                  Manage Allocations
                </Button>
              </Link>
              <Link href="/approve-topics">
                <Button size="sm" className="rounded-full px-4 h-10 text-xs font-semibold">
                  <CheckSquare className="w-3.5 h-3.5 mr-1.5" />
                  Review Topics ({stats?.pendingTopics ?? 0})
                </Button>
              </Link>
            </>
          ),
        })}

        {renderConflictBanners()}

        {/* Role-Tailored Summary Cards */}
        {isLoadingStats ? renderStatsSkeleton() : isAdmin ? (
          <div
            className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-6 mb-8 animate-md-in"
            style={{ animationDelay: "90ms", animationFillMode: "both" }}
          >
            <StatsCard
              title="Registered Students"
              value={overview?.totalStudents ?? 0}
              icon={<GraduationCap className="w-6 h-6 text-md-primary" />}
              iconBgColor="bg-transparent"
              borderColor="primary"
              change={{
                value: `BCA ${overview?.bcaStudents ?? 0} • MCA ${overview?.mcaStudents ?? 0}`,
                label: "enrolled cohorts",
                positive: true,
              }}
              onClick={() => setLocation("/user-management")}
            />
            <StatsCard
              title="Faculty & Topic Bank"
              value={stats?.approvedTopics ?? 0}
              icon={<BookOpen className="w-6 h-6 text-md-tertiary" />}
              iconBgColor="bg-transparent"
              borderColor="secondary"
              change={{
                value: `${overview?.activeSupervisors ?? 0}/${overview?.totalSupervisors ?? 0} faculty`,
                label: `${stats?.pendingTopics ?? 0} pending review`,
                positive: (stats?.pendingTopics ?? 0) === 0,
              }}
              onClick={() => setLocation("/supervisor-management")}
            />
            <StatsCard
              title="Active Projects"
              value={stats?.totalProjects ?? 0}
              icon={<BarChart3 className="w-6 h-6 text-md-primary" />}
              iconBgColor="bg-transparent"
              borderColor="accent"
              change={{
                value: `${stats?.averageProgress ?? 0}% avg`,
                label: `${stats?.unassignedStudents ?? 0} unassigned`,
                positive: (stats?.unassignedStudents ?? 0) === 0,
              }}
              onClick={() => setLocation("/projects")}
            />
            <StatsCard
              title="GitHub Compliance"
              value={`${overview?.githubComplianceRate ?? 0}%`}
              icon={<FolderGit2 className={`w-6 h-6 ${(overview?.githubMissingStudents ?? 0) === 0 ? "text-md-tertiary" : "text-md-error"}`} />}
              iconBgColor="bg-transparent"
              borderColor={(overview?.githubMissingStudents ?? 0) === 0 ? "secondary" : "destructive"}
              change={{
                value: `${overview?.githubLinkedStudents ?? 0}/${overview?.totalStudents ?? 0} linked`,
                label: `${overview?.githubMissingStudents ?? 0} pending`,
                positive: (overview?.githubMissingStudents ?? 0) === 0,
              }}
              onClick={() => setLocation("/user-management")}
            />
          </div>
        ) : (
          <div
            className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-6 mb-8 animate-md-in"
            style={{ animationDelay: "90ms", animationFillMode: "both" }}
          >
            <StatsCard
              title="Pending Approvals"
              value={pendingTotalCount}
              icon={<Clock className={`w-6 h-6 ${pendingTotalCount > 0 ? "text-md-error" : "text-md-tertiary"}`} />}
              iconBgColor="bg-transparent"
              borderColor={pendingTotalCount > 0 ? "destructive" : "secondary"}
              change={{
                value: `${stats?.pendingTopics ?? 0} coordinator`,
                label: `${overview?.pendingSupervisorTopics ?? 0} faculty queue`,
                positive: pendingTotalCount === 0,
              }}
              onClick={() => setLocation("/approve-topics")}
            />
            <StatsCard
              title="Allotted Teams"
              value={`${overview?.teamsWithTopic ?? 0}/${overview?.totalGroups ?? 0}`}
              icon={<Users className="w-6 h-6 text-md-primary" />}
              iconBgColor="bg-transparent"
              borderColor="primary"
              change={{
                value: `${stats?.unassignedStudents ?? 0}`,
                label: "unassigned students",
                positive: (stats?.unassignedStudents ?? 0) === 0,
              }}
              onClick={() => setLocation("/manage-project")}
            />
            <StatsCard
              title="Evaluation Coverage"
              value={`${overview?.evaluatedProjects ?? 0}/${stats?.totalProjects ?? 0}`}
              icon={<Award className="w-6 h-6 text-md-tertiary" />}
              iconBgColor="bg-transparent"
              borderColor="secondary"
              change={{
                value: `${overview?.pendingEvaluations ?? 0} pending`,
                label: overview?.evaluatedProjects ? `Avg ${overview.averageScore}/100` : "awaiting grades",
                positive: (overview?.pendingEvaluations ?? 0) === 0,
              }}
              onClick={() => setLocation("/track-progress")}
            />
            <StatsCard
              title="Cohort Progress"
              value={`${stats?.averageProgress ?? 0}%`}
              icon={<UserCheck className="w-6 h-6 text-md-primary" />}
              iconBgColor="bg-transparent"
              borderColor="accent"
              change={{
                value: `${overview?.teamsWithSupervisor ?? 0} teams`,
                label: `${overview?.availableTopics ?? 0} open topics`,
                positive: (stats?.averageProgress ?? 0) >= 40,
              }}
              onClick={() => setLocation("/track-progress")}
            />
          </div>
        )}

        {/* Main Content Tabs */}
        <Card
          className="mb-8 border-0 animate-md-in"
          style={{ animationDelay: "150ms", animationFillMode: "both" }}
        >
          <Tabs defaultValue="pendingApprovals">
            <div className="border-b border-md-outline-variant/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-6 py-4">
              <TabsList className="w-full sm:w-auto overflow-x-auto justify-start">
                <TabsTrigger value="pendingApprovals">Pending Topic Approvals</TabsTrigger>
                <TabsTrigger value="cohortHealth">
                  {isAdmin ? "Cohort & GitHub Readiness" : "Cohort Allocation Health"}
                </TabsTrigger>
                <TabsTrigger value="projectProgress">Milestone Phases</TabsTrigger>
              </TabsList>
              <div className="inline-flex items-center gap-2 text-xs font-medium text-md-on-surface-variant shrink-0 px-1">
                <span className="h-2 w-2 rounded-full bg-md-tertiary" aria-hidden="true" />
                Live database metrics
              </div>
            </div>

            <TabsContent value="pendingApprovals" className="p-6 mt-0">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-lg font-bold text-md-on-surface">Pending Topics Queue</h3>
                <Link href="/approve-topics">
                  <Button variant="ghost" size="sm" className="rounded-full text-xs h-9 px-3.5 font-semibold text-md-primary">
                    Open Full Queue
                    <ArrowRight className="w-3.5 h-3.5 ml-1.5" />
                  </Button>
                </Link>
              </div>
              {isLoadingTopics ? (
                <div className="space-y-3">
                  {Array(3).fill(0).map((_, i) => (
                    <div key={i} className="flex justify-between items-center p-4 rounded-2xl bg-md-surface-container-low">
                      <div className="space-y-2">
                        <Skeleton className="h-5 w-48 rounded-xl" />
                        <Skeleton className="h-4 w-72 sm:w-96 rounded-xl" />
                      </div>
                      <Skeleton className="h-9 w-20 rounded-full" />
                    </div>
                  ))}
                </div>
              ) : (
                <div className="overflow-x-auto rounded-2xl bg-md-surface-container-low border-0 p-2">
                  <Table>
                    <TableHeader>
                      <TableRow className="border-b border-md-outline-variant/50 hover:bg-transparent">
                        <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-md-on-surface-variant">Topic</TableHead>
                        <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-md-on-surface-variant">Course</TableHead>
                        <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-md-on-surface-variant">Submitted By</TableHead>
                        <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-md-on-surface-variant">Date</TableHead>
                        <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-md-on-surface-variant text-right">Action</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {pendingTopics.length > 0 ? (
                        pendingTopics.map((topic: PendingTopic) => (
                          <TableRow key={topic.id} className="border-b border-md-outline-variant/50 hover:bg-md-primary/5 last:border-0">
                            <TableCell>
                              <div>
                                <p className="font-semibold text-md-on-surface">{topic.title}</p>
                                <p className="text-xs text-md-on-surface-variant mt-0.5 line-clamp-1">{(topic.description || "").substring(0, 60)}...</p>
                              </div>
                            </TableCell>
                            <TableCell>
                              <span className="inline-flex px-3 py-1 text-[10px] font-semibold rounded-full bg-md-secondary-container text-md-primary">
                                {topic.course}
                              </span>
                            </TableCell>
                            <TableCell>
                              <div className="flex items-center space-x-2.5">
                                <div className="w-9 h-9 rounded-full bg-md-secondary-container flex items-center justify-center shrink-0">
                                  <span className="text-md-primary font-bold text-xs">
                                    {topic.submittedBy?.firstName?.charAt(0) || ""}
                                    {topic.submittedBy?.lastName?.charAt(0) || ""}
                                  </span>
                                </div>
                                <span className="text-sm font-medium text-md-on-surface">{topic.submittedBy?.firstName} {topic.submittedBy?.lastName}</span>
                              </div>
                            </TableCell>
                            <TableCell className="text-xs tabular-nums text-md-on-surface-variant">
                              {new Date(topic.createdAt).toLocaleDateString()}
                            </TableCell>
                            <TableCell className="text-right">
                              <Button
                                variant="default"
                                size="sm"
                                className="rounded-full px-4 h-9 text-xs font-semibold"
                                onClick={() => openTopicModal(topic)}
                              >
                                Review
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))
                      ) : (
                        <TableRow>
                          <TableCell colSpan={5} className="text-center py-8 text-xs font-medium text-md-on-surface-variant">
                            No pending topics to approve
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              )}
            </TabsContent>

            <TabsContent value="cohortHealth" className="p-6 mt-0">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {(["BCA", "MCA"] as const).map((program) => {
                  const data = overview?.courseBreakdown?.[program];
                  const ghPct = data && data.students > 0
                    ? Math.round((data.githubLinked / data.students) * 100)
                    : 0;
                  return (
                    <div
                      key={program}
                      className="rounded-2xl bg-md-surface-container-low border-0 p-5 space-y-4"
                    >
                      <div className="flex items-center justify-between">
                        <h4 className="text-base font-bold text-md-on-surface">{program} Program</h4>
                        <Badge
                          variant="outline"
                          className="rounded-full border-0 bg-md-secondary-container px-3 py-1 text-[11px] font-semibold text-md-primary"
                        >
                          {data?.students ?? 0} Students
                        </Badge>
                      </div>
                      <div className="grid grid-cols-3 gap-3 text-center">
                        <div className="p-3 rounded-2xl bg-md-surface-container shadow-sm border-0">
                          <p className="text-[10px] font-medium uppercase tracking-[0.04em] text-md-on-surface-variant">Teams</p>
                          <p className="font-medium tabular-nums text-lg text-md-on-surface mt-0.5">{data?.groups ?? 0}</p>
                        </div>
                        <div className="p-3 rounded-2xl bg-md-surface-container shadow-sm border-0">
                          <p className="text-[10px] font-medium uppercase tracking-[0.04em] text-md-on-surface-variant">Projects</p>
                          <p className="font-medium tabular-nums text-lg text-md-on-surface mt-0.5">{data?.projects ?? 0}</p>
                        </div>
                        <div className="p-3 rounded-2xl bg-md-surface-container shadow-sm border-0">
                          <p className="text-[10px] font-medium uppercase tracking-[0.04em] text-md-on-surface-variant">GitHub</p>
                          <p className="font-medium tabular-nums text-lg text-md-tertiary mt-0.5">{ghPct}%</p>
                        </div>
                      </div>
                      <div className="space-y-2">
                        <div className="flex justify-between items-center">
                          <span className="text-[11px] font-medium text-md-on-surface-variant">Average Project Progress</span>
                          <span className="text-xs font-bold tabular-nums text-md-primary">{data?.avgProgress ?? 0}%</span>
                        </div>
                        <Progress
                          value={data?.avgProgress ?? 0}
                          className="h-2.5 rounded-full bg-md-surface-container-low shadow-inner [&>div]:bg-gradient-to-r [&>div]:from-md-primary [&>div]:to-md-tertiary [&>div]:rounded-full"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="mt-5 flex justify-end gap-3 flex-wrap">
                <Link href="/team-management">
                  <Button variant="outline" size="sm" className="rounded-full px-4 h-9 text-xs font-semibold">Open Team Management</Button>
                </Link>
                <Link href="/track-progress">
                  <Button variant="outline" size="sm" className="rounded-full px-4 h-9 text-xs font-semibold">Detailed Progress Tracker</Button>
                </Link>
              </div>
            </TabsContent>

            <TabsContent value="projectProgress" className="p-6 mt-0">
              <Progress3D stats={stats?.projectPhases as any} />
              <div className="mt-4 text-center">
                <Link href="/track-progress">
                  <Button variant="link" className="text-md-primary font-semibold">View detailed progress</Button>
                </Link>
              </div>
            </TabsContent>
          </Tabs>
        </Card>

        {/* Bottom Two-Column Section */}
        <div
          className="grid grid-cols-1 lg:grid-cols-2 gap-6 animate-md-in"
          style={{ animationDelay: "210ms", animationFillMode: "both" }}
        >
          <Card className="border-0">
            <CardHeader className="pb-4 border-b border-md-outline-variant/50 flex flex-row items-center justify-between space-y-0 gap-2">
              <CardTitle className="text-base md:text-lg font-bold text-md-on-surface">
                {isAdmin ? "University Operations Summary" : "Cohort Status & Department Breakdown"}
              </CardTitle>
              <Link href={isAdmin ? "/system-management" : "/track-progress"}>
                <Button variant="ghost" size="sm" className="rounded-full h-8 px-3 text-xs font-semibold text-md-primary shrink-0">
                  Details
                  <ArrowRight className="w-3.5 h-3.5 ml-1" />
                </Button>
              </Link>
            </CardHeader>
            <CardContent className="p-6 space-y-5">
              <div className="grid grid-cols-2 gap-4">
                <div className="p-4 rounded-2xl bg-md-surface-container-low border-0 transition-all duration-300 ease-md hover:bg-md-primary/5 hover:shadow-sm">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-md-on-surface-variant">Available Open Topics</p>
                  <p className="text-2xl font-medium tabular-nums text-md-on-surface mt-1">{overview?.availableTopics ?? 0}</p>
                </div>
                <div className="p-4 rounded-2xl bg-md-surface-container-low border-0 transition-all duration-300 ease-md hover:bg-md-primary/5 hover:shadow-sm">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-md-on-surface-variant">Teams With Mentor</p>
                  <p className="text-2xl font-medium tabular-nums text-md-on-surface mt-1">
                    {overview?.teamsWithSupervisor ?? 0}<span className="text-sm font-medium text-md-on-surface-variant">/{overview?.totalGroups ?? 0}</span>
                  </p>
                </div>
                <div className="p-4 rounded-2xl bg-md-surface-container-low border-0 transition-all duration-300 ease-md hover:bg-md-primary/5 hover:shadow-sm">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-md-on-surface-variant">Evaluated Projects</p>
                  <p className="text-2xl font-medium tabular-nums text-md-tertiary mt-1">
                    {overview?.evaluatedProjects ?? 0} <span className="text-xs font-medium text-md-on-surface-variant">({overview?.averageScore ?? 0}%)</span>
                  </p>
                </div>
                <div className="p-4 rounded-2xl bg-md-surface-container-low border-0 transition-all duration-300 ease-md hover:bg-md-primary/5 hover:shadow-sm">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-md-on-surface-variant">GitHub Missing</p>
                  <p className={`text-2xl font-medium tabular-nums mt-1 ${(overview?.githubMissingStudents ?? 0) > 0 ? "text-md-error" : "text-md-tertiary"}`}>
                    {overview?.githubMissingStudents ?? 0}
                  </p>
                </div>
              </div>
              {renderPhaseBarChart()}
            </CardContent>
          </Card>

          {renderRecentActivityCard(
            isAdmin ? "Recent Portal Activity" : "Recent Cohort Activity",
            "No recent activity recorded yet."
          )}
        </div>
      </>
    );
  };

  return (
    <MainLayout>
      {renderContent()}

      {/* Review Topic Modal */}
      {selectedTopic && (
        <Modal
          isOpen={isTopicModalOpen}
          onClose={() => {
            setIsTopicModalOpen(false);
            setSelectedTopic(null);
            setFeedback("");
          }}
          title="Review Project Topic"
        >
          <div className="mb-4">
            <h4 className="font-medium mb-2">{selectedTopic.title}</h4>
            <p className="text-sm text-muted-foreground">{selectedTopic.description}</p>
          </div>

          <div className="grid grid-cols-2 gap-4 mb-4">
            <div>
              <p className="text-sm text-muted-foreground">Submitted By</p>
              <p className="font-medium">
                {selectedTopic.submittedBy?.firstName} {selectedTopic.submittedBy?.lastName}
              </p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Department</p>
              <p className="font-medium">General</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Date Submitted</p>
              <p className="font-medium">
                {new Date(selectedTopic.createdAt).toLocaleDateString()}
              </p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Estimated Complexity</p>
              <p className="font-medium">{selectedTopic.estimatedComplexity}</p>
            </div>
          </div>

          <div className="mb-4">
            <label className="block text-sm font-medium text-md-on-surface mb-1.5">Feedback (optional)</label>
            <Textarea
              rows={3}
              className="w-full text-sm rounded-3xl border-0 ring-1 ring-inset ring-md-outline-variant/60 bg-md-surface-container-low px-5 py-3.5 text-md-on-surface shadow-sm placeholder:text-md-on-surface-variant/75 focus-visible:outline-none focus-visible:bg-md-surface-container-high focus-visible:ring-2 focus-visible:ring-md-primary"
              placeholder="Add any feedback or suggestions..."
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
            />
          </div>

          <div className="flex space-x-3 justify-end">
            <Button
              variant="outline"
              className="rounded-full px-5"
              onClick={() => {
                setIsTopicModalOpen(false);
                setSelectedTopic(null);
                setFeedback("");
              }}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              className="rounded-full px-5"
              onClick={() => handleTopicAction(selectedTopic.id, 'reject')}
            >
              Reject Topic
            </Button>
            <Button
              variant="default"
              className="rounded-full px-5 font-semibold"
              onClick={() => handleTopicAction(selectedTopic.id, 'approve')}
            >
              Approve Topic
            </Button>
          </div>
        </Modal>
      )}

      {/* Enrollment Conflict Resolution Dialog */}
      <Dialog open={isConflictModalOpen} onOpenChange={setIsConflictModalOpen}>
        <DialogContent className="sm:max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <div className="flex items-center gap-2 text-amber-500">
              <AlertTriangle className="h-5 w-5" />
              <DialogTitle>Resolve Enrolment Conflict</DialogTitle>
            </div>
            <DialogDescription className="text-md-on-surface-variant">
              Multiple students are currently assigned the same enrolment number. Update the enrolment number for the student(s) to resolve the conflict. Their username and login credentials will automatically update.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 my-2">
            {conflicts.map((conflict, idx) => (
              <div key={conflict.enrollmentNumber} className="rounded-2xl bg-md-surface-container-low border-0 overflow-hidden">
                <div className="py-3 px-4 border-b border-md-outline-variant/50">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-[11px] font-semibold text-md-on-surface-variant uppercase tracking-wider">
                      Conflict #{idx + 1}
                    </span>
                    <span className="font-mono text-[10px] font-bold bg-md-secondary-container text-amber-600 dark:text-amber-400 px-2.5 py-0.5 rounded-full">
                      Enrolment: {conflict.enrollmentNumber} ({conflict.count} Students)
                    </span>
                  </div>
                </div>
                <div className="p-3.5 space-y-3">
                  {conflict.students.map((student) => (
                    <div key={student.id} className="p-4 rounded-2xl bg-md-surface-container shadow-sm border-0 space-y-2.5">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-sm">
                        <div>
                          <span className="font-semibold text-md-on-surface">{student.firstName} {student.lastName}</span>
                          <span className="font-mono text-[10px] uppercase text-md-on-surface-variant ml-2">({student.course || "BCA"})</span>
                          <p className="text-[11px] text-md-on-surface-variant font-mono">{student.email}</p>
                        </div>
                        <div className="text-right">
                          <span className="inline-block font-mono text-[10px] font-semibold px-2.5 py-0.5 rounded-full bg-md-surface-container-low text-md-primary">
                            {student.projectTeamId ? `Team ${student.projectTeamId}` : (student.groupName || "No Team Assigned")}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 pt-1">
                        <Input
                          placeholder={`Enter new enrolment for ${student.firstName}`}
                          value={newEnrollmentInputs[student.id] ?? ""}
                          onChange={(e) => setNewEnrollmentInputs(prev => ({ ...prev, [student.id]: e.target.value }))}
                          className="font-mono text-sm h-12"
                        />
                        <Button
                          size="sm"
                          className="rounded-full h-10 px-4 text-xs shrink-0"
                          disabled={
                            (resolveConflictMutation.isPending && resolvingStudentId === student.id) ||
                            !newEnrollmentInputs[student.id]?.trim() ||
                            newEnrollmentInputs[student.id]?.trim() === student.enrollmentNumber
                          }
                          onClick={() => {
                            const val = newEnrollmentInputs[student.id]?.trim();
                            if (!val) return;
                            setResolvingStudentId(student.id);
                            resolveConflictMutation.mutate({
                              userId: student.id,
                              newEnrollmentNumber: val
                            });
                          }}
                        >
                          {resolveConflictMutation.isPending && resolvingStudentId === student.id ? "Updating..." : "Update Enrolment"}
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <DialogFooter className="pt-2">
            <Button variant="outline" className="rounded-full" onClick={() => setIsConflictModalOpen(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Supervisor Conflict Resolution Modal */}
      <SupervisorConflictModal
        open={isSupervisorConflictModalOpen}
        onOpenChange={setIsSupervisorConflictModalOpen}
        conflicts={supervisorConflicts}
      />
    </MainLayout>
  );
}

// Helper functions for activity icons (Material You tonal palette)
function getActivityIcon(type: string) {
  switch (type) {
    case 'topic_submitted':
      return <CheckSquare className="w-4 h-4 text-md-on-primary-container" />;
    case 'topic_selected':
      return <Users className="w-4 h-4 text-md-on-tertiary-container" />;
    case 'deadline':
      return <Bell className="w-4 h-4 text-md-on-secondary-container" />;
    case 'warning':
      return <AlertCircle className="w-4 h-4 text-md-on-error-container" />;
    default:
      return <Bell className="w-4 h-4 text-md-on-surface-variant" />;
  }
}

function getActivityIconBgColor(type: string) {
  switch (type) {
    case 'topic_submitted':
      return 'rounded-full bg-md-primary-container shrink-0';
    case 'topic_selected':
      return 'rounded-full bg-md-tertiary-container shrink-0';
    case 'deadline':
      return 'rounded-full bg-md-secondary-container shrink-0';
    case 'warning':
      return 'rounded-full bg-md-error-container shrink-0';
    default:
      return 'rounded-full bg-md-surface-container-low shrink-0';
  }
}
