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

  const renderRecentActivityCard = (title: string, emptyText: string) => (
    <Card>
      <CardHeader className="pb-3 border-b border-border flex flex-row items-center justify-between space-y-0">
        <CardTitle className="text-lg font-semibold flex items-center gap-2">
          <Bell className="w-4 h-4 text-primary" />
          {title}
        </CardTitle>
        <Badge variant="outline" className="text-[11px] font-medium">
          Live (30s)
        </Badge>
      </CardHeader>
      <CardContent className="p-4">
        {isLoadingActivities ? (
          <div className="space-y-4">
            {Array(4).fill(0).map((_, i) => (
              <div key={i} className="flex items-start space-x-3">
                <Skeleton className="h-9 w-9 rounded-full shrink-0" />
                <div className="space-y-2 flex-1">
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-3 w-1/3" />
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
          <p className="text-sm text-muted-foreground text-center py-8">
            {emptyText}
          </p>
        )}
      </CardContent>
    </Card>
  );

  const renderStatsSkeleton = () => (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
      {Array(4).fill(0).map((_, i) => (
        <Card key={i} className="p-4">
          <Skeleton className="h-5 w-28 mb-2" />
          <Skeleton className="h-8 w-16 mb-2" />
          <Skeleton className="h-4 w-32" />
        </Card>
      ))}
    </div>
  );

  const renderConflictBanners = () => (
    <>
      {conflicts.length > 0 && (
        <Card className="mb-6 border-2 border-amber-500/60 bg-gradient-to-r from-amber-500/15 via-amber-500/10 to-orange-500/15 shadow-sm">
          <CardHeader className="pb-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-full bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0">
                  <AlertTriangle className="h-5 w-5 animate-pulse" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <CardTitle className="text-lg font-bold text-amber-900 dark:text-amber-300">
                      Enrolment Conflict Detected
                    </CardTitle>
                    <span className="bg-destructive text-destructive-foreground text-xs font-bold px-2 py-0.5 rounded-full">
                      {conflicts.length} {conflicts.length === 1 ? "Conflict" : "Conflicts"}
                    </span>
                  </div>
                  <CardDescription className="text-amber-800/90 dark:text-amber-400/90 mt-0.5">
                    The system detected multiple students sharing the same enrolment number. Please resolve the conflict by changing their enrolment number.
                  </CardDescription>
                </div>
              </div>
              <Button
                variant="destructive"
                className="shrink-0 font-semibold shadow-sm"
                onClick={() => setIsConflictModalOpen(true)}
              >
                <AlertCircle className="w-4 h-4 mr-2" />
                Resolve Enrolment Conflict
              </Button>
            </div>
          </CardHeader>
          <CardContent className="pt-0">
            <div className="bg-background/80 dark:bg-background/40 backdrop-blur rounded-lg p-3 border border-amber-500/20 divide-y divide-border">
              {conflicts.map((conflict) => (
                <div key={conflict.enrollmentNumber} className="py-2.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-semibold bg-muted px-2 py-0.5 rounded text-xs border border-border">
                      {conflict.enrollmentNumber}
                    </span>
                    <span className="text-muted-foreground text-xs">shared by:</span>
                    <span className="font-medium text-foreground text-xs">
                      {conflict.students.map(s => `${s.firstName} ${s.lastName} (${s.projectTeamId ? `Team ${s.projectTeamId}` : (s.groupName || 'No Team')})`).join(" & ")}
                    </span>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    className="text-xs h-7 self-start sm:self-auto border-amber-500/40 hover:bg-amber-500/10 text-amber-700 dark:text-amber-300"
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
        <Card className="mb-6 border-2 border-indigo-500/60 bg-gradient-to-r from-indigo-500/15 via-purple-500/10 to-amber-500/15 shadow-sm">
          <CardHeader className="pb-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-full bg-indigo-500/20 border border-indigo-500/40 flex items-center justify-center text-indigo-600 dark:text-indigo-400 shrink-0">
                  <ShieldAlert className="h-5 w-5 animate-pulse" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <CardTitle className="text-lg font-bold text-indigo-950 dark:text-indigo-200">
                      Supervisor Allotment Conflict Detected
                    </CardTitle>
                    <span className="bg-indigo-600 text-white text-xs font-bold px-2 py-0.5 rounded-full">
                      {supervisorConflicts.length} {supervisorConflicts.length === 1 ? "Conflict" : "Conflicts"}
                    </span>
                  </div>
                  <CardDescription className="text-indigo-900/80 dark:text-indigo-300/80 mt-0.5">
                    The system detected {supervisorConflicts.length} team(s) where the allotted supervisor differs from the project topic proposer. Reconcile with <strong>Option 1 (Copy Project)</strong> or <strong>Option 2 (Migrate Project)</strong>.
                  </CardDescription>
                </div>
              </div>
              <Button
                className="shrink-0 font-semibold shadow-sm bg-indigo-600 hover:bg-indigo-700 text-white"
                onClick={() => setIsSupervisorConflictModalOpen(true)}
              >
                <AlertCircle className="w-4 h-4 mr-2" />
                Resolve Supervisor Conflicts
              </Button>
            </div>
          </CardHeader>
          <CardContent className="pt-0">
            <div className="bg-background/80 dark:bg-background/40 backdrop-blur rounded-lg p-3 border border-indigo-500/20 divide-y divide-border">
              {supervisorConflicts.slice(0, 3).map((conflict) => (
                <div key={conflict.groupId} className="py-2.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-foreground text-xs">
                      {conflict.groupName} ({conflict.projectTeamId || conflict.course})
                    </span>
                    <span className="text-muted-foreground text-xs">•</span>
                    <span className="font-mono text-xs bg-muted px-1.5 py-0.5 rounded text-primary">
                      {conflict.topicCode || `TOPIC-${conflict.topicId}`}
                    </span>
                    <span className="text-xs text-foreground font-medium truncate max-w-[200px]" title={conflict.topicTitle}>
                      "{conflict.topicTitle}"
                    </span>
                    <span className="text-xs text-muted-foreground">
                      (Old: <strong className="text-foreground">{conflict.oldSupervisor.name}</strong> ➔ New: <strong className="text-primary">{conflict.newSupervisor.name}</strong>)
                    </span>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    className="text-xs h-7 self-start sm:self-auto border-indigo-500/40 hover:bg-indigo-500/10 text-indigo-700 dark:text-indigo-300"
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
                    className="text-xs text-indigo-600 dark:text-indigo-400 h-6"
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
          <div className="mb-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 flex-wrap mb-1">
                  <h1 className="text-2xl font-bold text-foreground">Welcome back, {user.firstName}!</h1>
                  {(user as any).course && (
                    <Badge variant="outline" className="text-xs font-semibold border-primary/30 text-primary bg-primary/5">
                      {(user as any).course} Student
                    </Badge>
                  )}
                  {(user as any).enrollmentNumber && (
                    <Badge variant="secondary" className="font-mono text-xs">
                      {(user as any).enrollmentNumber}
                    </Badge>
                  )}
                </div>
                <p className="text-muted-foreground">Track your academic project milestones, faculty mentorship, team GitHub details, and evaluations.</p>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <GitHubBadge
                  githubUsername={studentGithub}
                  githubProfileUrl={(user as any).githubProfileUrl}
                  githubRepoUrl={(user as any).githubRepoUrl}
                  showRepo
                  showMissing
                />
                <Link href="/settings">
                  <Button variant="outline" size="sm" className="h-7 text-xs">
                    {studentGithub ? "Edit GitHub" : "Link GitHub"}
                  </Button>
                </Link>
              </div>
            </div>
          </div>

          {/* Student KPI Summary Cards */}
          {isLoadingStats ? renderStatsSkeleton() : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
              <StatsCard
                title="Project Progress"
                value={`${progressPct}%`}
                icon={<BarChart3 className="w-6 h-6 text-primary" />}
                iconBgColor="bg-primary/10"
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
                icon={<Award className="w-6 h-6 text-secondary" />}
                iconBgColor="bg-secondary/10"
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
                icon={<Users className="w-6 h-6 text-accent" />}
                iconBgColor="bg-accent/10"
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
                icon={<FolderGit2 className="w-6 h-6 text-primary" />}
                iconBgColor={studentGithub ? "bg-emerald-500/10" : "bg-destructive/10"}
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
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-6">
            {isLoadingMyProjects ? (
              <Skeleton className="h-44 col-span-full" />
            ) : project ? (
              <>
                <Card className="col-span-1 md:col-span-2 bg-gradient-to-br from-primary/5 to-transparent border-primary/20">
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2 flex-wrap">
                        {project.topic?.topicCode && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-mono font-bold bg-purple-100 text-purple-700 dark:bg-purple-900/50 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                            {project.topic.topicCode}
                          </span>
                        )}
                        {project.topic?.course && (
                          <Badge variant="outline" className="text-xs font-semibold border-primary/30 text-primary bg-primary/5">
                            {project.topic.course}
                          </Badge>
                        )}
                      </div>
                      <Link href="/projects">
                        <Button size="sm" variant="outline" className="h-7 text-xs">
                          Open Project Workspace
                          <ArrowRight className="w-3.5 h-3.5 ml-1" />
                        </Button>
                      </Link>
                    </div>
                    <CardTitle className="text-xl text-primary mt-1">{project.topic?.title}</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <p className="text-muted-foreground line-clamp-3 text-sm">{project.topic?.description}</p>
                    <div className="space-y-1.5">
                      <div className="flex justify-between text-xs font-medium">
                        <span className="text-muted-foreground">Completion Progress</span>
                        <span className="text-foreground font-semibold">{progressPct}%</span>
                      </div>
                      <Progress value={progressPct} className="h-2" />
                    </div>
                    <div className="flex flex-wrap gap-4 text-sm">
                      <div className="flex items-center gap-2">
                        <Clock className="w-4 h-4 text-muted-foreground" />
                        <span>Status: <span className="capitalize font-medium">{project.status?.replace('_', ' ')}</span></span>
                      </div>
                      {project.topic?.technology && (
                        <div className="flex items-center gap-2">
                          <FileText className="w-4 h-4 text-muted-foreground" />
                          <span>{project.topic.technology}</span>
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="pb-3 border-b border-border">
                    <CardTitle className="text-lg flex items-center gap-2">
                      <GraduationCap className="w-4 h-4 text-primary" />
                      Assigned Mentor
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="pt-4">
                    {supervisor ? (
                      <div className="flex items-start gap-4">
                        <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-lg shrink-0">
                          {supervisor.firstName?.[0]}{supervisor.lastName?.[0]}
                        </div>
                        <div className="min-w-0 space-y-1">
                          <p className="font-semibold text-foreground truncate">
                            {supervisor.prefix ? `${supervisor.prefix} ` : ""}{supervisor.firstName} {supervisor.lastName}
                          </p>
                          {supervisor.designation && (
                            <p className="text-xs font-medium text-primary truncate">{supervisor.designation}</p>
                          )}
                          {supervisor.department && (
                            <p className="text-xs text-muted-foreground truncate">{supervisor.department}</p>
                          )}
                          {supervisor.email && (
                            <p className="text-xs text-muted-foreground truncate">{supervisor.email}</p>
                          )}
                        </div>
                      </div>
                    ) : (
                      <p className="text-sm text-muted-foreground italic">No supervisor assigned yet</p>
                    )}
                    {sStats?.latestFeedback && (
                      <div className="mt-4 pt-3 border-t border-border">
                        <p className="text-xs font-semibold text-muted-foreground mb-1">Latest Mentor Feedback</p>
                        <p className="text-xs text-foreground bg-muted/50 rounded-md p-2.5 border border-border/60">
                          "{sStats.latestFeedback}"
                        </p>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </>
            ) : (
              <Card className="col-span-full p-8 text-center border-dashed">
                <div className="flex flex-col items-center gap-3">
                  <AlertTriangle className="w-10 h-10 text-yellow-500" />
                  <h3 className="text-lg font-semibold">No Project Selected</h3>
                  <p className="text-muted-foreground">
                    There are currently <strong>{sStats?.availableCourseTopics ?? 0}</strong> approved topics available in your course.
                  </p>
                  <div className="flex gap-2">
                    <Link href="/student-topics">
                      <Button>Browse Topics</Button>
                    </Link>
                    <Link href="/student-groups">
                      <Button variant="outline">Manage Team</Button>
                    </Link>
                  </div>
                </div>
              </Card>
            )}
          </div>

          {/* Student Bottom Widgets: Team GitHub Roster + Course Activity */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader className="pb-3 border-b border-border flex flex-row items-center justify-between space-y-0">
                <div>
                  <CardTitle className="text-lg font-semibold flex items-center gap-2">
                    <Users className="w-4 h-4 text-primary" />
                    My Project Team & GitHub Roster
                  </CardTitle>
                  <CardDescription className="text-xs mt-0.5">
                    {team ? `${team.name}${team.projectTeamId ? ` (${team.projectTeamId})` : ""}` : "Create or accept a team invite to collaborate"}
                  </CardDescription>
                </div>
                <Link href="/student-groups">
                  <Button variant="outline" size="sm" className="h-7 text-xs">
                    {team ? "Open Team" : "Join Team"}
                  </Button>
                </Link>
              </CardHeader>
              <CardContent className="p-4">
                {team && team.members.length > 0 ? (
                  <div className="space-y-3">
                    {team.members.map((member) => (
                      <div key={member.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 rounded-lg border border-border/70 bg-muted/20">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-foreground truncate">
                            {member.firstName} {member.lastName}
                            {member.id === user.id && (
                              <span className="ml-1.5 text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-primary/10 text-primary">You</span>
                            )}
                          </p>
                          {member.enrollmentNumber && (
                            <p className="text-xs font-mono text-muted-foreground">{member.enrollmentNumber}</p>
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
                  <p className="text-sm text-muted-foreground text-center py-8">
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
          <div className="mb-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 flex-wrap mb-1">
                  <h1 className="text-2xl font-bold text-foreground">
                    Welcome back, {user.prefix ? `${user.prefix} ` : ""}{user.firstName}!
                  </h1>
                  <Badge variant="outline" className="text-xs font-semibold border-primary/30 text-primary bg-primary/5">
                    Faculty Mentor Portal
                  </Badge>
                </div>
                <p className="text-muted-foreground">
                  Monitor your mentored student teams, review GitHub repositories, and complete pending evaluations.
                </p>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <Link href="/supervisor-evaluations">
                  <Button variant="outline">
                    <Award className="w-4 h-4 mr-2" />
                    Evaluate Students
                  </Button>
                </Link>
                <Button onClick={() => setLocation("/topics?action=submit")}>
                  Submit New Topic
                </Button>
              </div>
            </div>
          </div>

          {/* MCA Suggestions Notice */}
          {(sup?.mcaSuggestionsPending ?? 0) > 0 && (
            <Card className="mb-6 border border-amber-500/50 bg-amber-500/10">
              <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <AlertCircle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
                  <p className="text-sm font-medium text-foreground">
                    You have <strong>{sup?.mcaSuggestionsPending}</strong> MCA student-proposed topic suggestion(s) awaiting your endorsement.
                  </p>
                </div>
                <Link href="/topics">
                  <Button size="sm" variant="outline" className="border-amber-500/40">
                    Review Suggestions
                    <ArrowRight className="w-3.5 h-3.5 ml-1" />
                  </Button>
                </Link>
              </CardContent>
            </Card>
          )}

          {/* Faculty KPI Cards */}
          {isLoadingStats ? renderStatsSkeleton() : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
              <StatsCard
                title="Supervised Students"
                value={sup?.supervisedStudentCount ?? 0}
                icon={<Users className="w-6 h-6 text-primary" />}
                iconBgColor="bg-primary/10"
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
                icon={<BookOpen className="w-6 h-6 text-secondary" />}
                iconBgColor="bg-secondary/10"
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
                icon={<Award className="w-6 h-6 text-destructive" />}
                iconBgColor="bg-destructive/10"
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
                icon={<BarChart3 className="w-6 h-6 text-accent" />}
                iconBgColor="bg-accent/10"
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
          <Card className="mb-6">
            <CardHeader className="pb-3 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <CardTitle className="text-lg font-semibold">My Mentored Students & Live Progress</CardTitle>
                <CardDescription className="text-xs">
                  Direct view of your supervised teams, GitHub profiles, progress percentage, and grading status.
                </CardDescription>
              </div>
              <Link href="/supervisor-evaluations">
                <Button size="sm" variant="outline" className="h-8 text-xs">
                  Open Grading Console
                  <ArrowRight className="w-3.5 h-3.5 ml-1" />
                </Button>
              </Link>
            </CardHeader>
            <CardContent className="p-4">
              {isLoadingStats ? (
                <Skeleton className="h-44 w-full" />
              ) : mentored.length > 0 ? (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Student</TableHead>
                        <TableHead>Team & Topic</TableHead>
                        <TableHead>GitHub Profile</TableHead>
                        <TableHead>Progress</TableHead>
                        <TableHead>Score</TableHead>
                        <TableHead className="text-right">Action</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {mentored.slice(0, 8).map((s) => (
                        <TableRow key={s.projectId} className="hover:bg-muted/40">
                          <TableCell>
                            <div>
                              <p className="font-medium text-foreground text-sm">{s.firstName} {s.lastName}</p>
                              <p className="text-xs font-mono text-muted-foreground">{s.enrollmentNumber || s.email}</p>
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="max-w-[240px]">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {s.projectTeamId && (
                                  <Badge variant="outline" className="text-[10px] font-mono px-1.5 py-0">
                                    {s.projectTeamId}
                                  </Badge>
                                )}
                                {s.topicCode && (
                                  <Badge variant="secondary" className="text-[10px] font-mono px-1.5 py-0">
                                    {s.topicCode}
                                  </Badge>
                                )}
                              </div>
                              <p className="text-xs text-muted-foreground truncate mt-0.5" title={s.topicTitle}>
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
                            <div className="flex items-center gap-2">
                              <Progress value={s.progress} className="h-1.5 flex-1" />
                              <span className="text-xs font-medium w-8 text-right">{s.progress}%</span>
                            </div>
                          </TableCell>
                          <TableCell>
                            {s.score !== null ? (
                              <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/20">
                                {s.score}/100
                              </Badge>
                            ) : (
                              <Badge variant="outline" className="text-amber-700 dark:text-amber-300 border-amber-500/40 bg-amber-500/10">
                                Pending
                              </Badge>
                            )}
                          </TableCell>
                          <TableCell className="text-right">
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 text-xs"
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
                <p className="text-sm text-muted-foreground text-center py-8">
                  No supervised students allotted yet. Approved topics picked by teams will appear here automatically.
                </p>
              )}
            </CardContent>
          </Card>

          {/* Faculty Bottom Widgets: My Topics Snapshot (Picked First) + Scoped Activity */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader className="pb-3 border-b border-border flex flex-row items-center justify-between space-y-0">
                <CardTitle className="text-lg font-semibold flex items-center gap-2">
                  <FileText className="w-4 h-4 text-primary" />
                  My Topics Snapshot
                </CardTitle>
                <Link href="/projects">
                  <Button variant="ghost" size="sm" className="h-7 text-xs">
                    View all
                    <ArrowRight className="w-3.5 h-3.5 ml-1" />
                  </Button>
                </Link>
              </CardHeader>
              <CardContent className="p-4">
                {myTopics.length > 0 ? (
                  <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                    {myTopics.slice(0, 8).map((t) => (
                      <div key={t.id} className="flex items-center justify-between gap-3 p-2.5 rounded-lg border border-border/70 bg-muted/20">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {t.topicCode && (
                              <span className="font-mono text-[11px] font-bold text-primary">{t.topicCode}</span>
                            )}
                            {t.course && (
                              <Badge variant="outline" className="text-[10px] px-1.5 py-0">{t.course}</Badge>
                            )}
                          </div>
                          <p className="text-sm font-medium text-foreground truncate">{t.title}</p>
                          {t.groupName && (
                            <p className="text-xs text-muted-foreground">
                              Team: {t.groupName}{t.projectTeamId ? ` (${t.projectTeamId})` : ""}
                            </p>
                          )}
                        </div>
                        {t.isPicked ? (
                          <Badge className="shrink-0 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30">
                            Picked
                          </Badge>
                        ) : t.status === "approved" ? (
                          <Badge variant="outline" className="shrink-0 text-blue-600 dark:text-blue-400 border-blue-500/30">
                            Available
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="shrink-0 text-amber-700 dark:text-amber-300 border-amber-500/40 bg-amber-500/10">
                            Pending
                          </Badge>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground text-center py-8">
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
        <div className="mb-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 flex-wrap mb-1">
                <h1 className="text-2xl font-bold text-foreground">Welcome back, {user.firstName}!</h1>
                <Badge variant="outline" className="text-xs font-semibold border-primary/30 text-primary bg-primary/5">
                  {isAdmin ? "University Administration" : "Project Coordination"}
                </Badge>
                {courseFilter !== "all" && (
                  <Badge variant="secondary" className="text-xs font-mono">
                    {courseFilter} Filter Active
                  </Badge>
                )}
              </div>
              <p className="text-muted-foreground">
                {isAdmin
                  ? "Live university-wide visibility into student cohorts, faculty participation, GitHub compliance, and project governance."
                  : "Manage topic approvals, team-topic allocations, evaluation coverage, and cohort milestones in real time."}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {isAdmin ? (
                <>
                  <Link href="/system-management">
                    <Button variant="outline" size="sm">
                      <Settings className="w-4 h-4 mr-1.5" />
                      System Settings
                    </Button>
                  </Link>
                  <Link href="/user-management">
                    <Button size="sm">
                      <Users className="w-4 h-4 mr-1.5" />
                      User Directory
                    </Button>
                  </Link>
                </>
              ) : (
                <>
                  <Link href="/manage-project">
                    <Button variant="outline" size="sm">
                      <Users className="w-4 h-4 mr-1.5" />
                      Manage Allocations
                    </Button>
                  </Link>
                  <Link href="/approve-topics">
                    <Button size="sm">
                      <CheckSquare className="w-4 h-4 mr-1.5" />
                      Review Topics ({stats?.pendingTopics ?? 0})
                    </Button>
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>

        {renderConflictBanners()}

        {/* Role-Tailored Summary Cards */}
        {isLoadingStats ? renderStatsSkeleton() : isAdmin ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
            <StatsCard
              title="Registered Students"
              value={overview?.totalStudents ?? 0}
              icon={<GraduationCap className="w-6 h-6 text-primary" />}
              iconBgColor="bg-primary/10"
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
              icon={<BookOpen className="w-6 h-6 text-secondary" />}
              iconBgColor="bg-secondary/10"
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
              icon={<BarChart3 className="w-6 h-6 text-accent" />}
              iconBgColor="bg-accent/10"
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
              icon={<FolderGit2 className="w-6 h-6 text-primary" />}
              iconBgColor={(overview?.githubMissingStudents ?? 0) === 0 ? "bg-emerald-500/10" : "bg-destructive/10"}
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
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
            <StatsCard
              title="Pending Approvals"
              value={pendingTotalCount}
              icon={<Clock className="w-6 h-6 text-destructive" />}
              iconBgColor="bg-destructive/10"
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
              icon={<Users className="w-6 h-6 text-primary" />}
              iconBgColor="bg-primary/10"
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
              icon={<Award className="w-6 h-6 text-secondary" />}
              iconBgColor="bg-secondary/10"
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
              icon={<UserCheck className="w-6 h-6 text-accent" />}
              iconBgColor="bg-accent/10"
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
        <Card className="mb-6">
          <Tabs defaultValue="pendingApprovals">
            <div className="border-b border-border flex flex-col sm:flex-row sm:items-center justify-between pr-4">
              <TabsList className="mx-4 my-1.5">
                <TabsTrigger value="pendingApprovals">Pending Topic Approvals</TabsTrigger>
                <TabsTrigger value="cohortHealth">
                  {isAdmin ? "Cohort & GitHub Readiness" : "Cohort Allocation Health"}
                </TabsTrigger>
                <TabsTrigger value="projectProgress">Milestone Phases</TabsTrigger>
              </TabsList>
              <div className="px-4 pb-2 sm:pb-0 text-xs text-muted-foreground">
                Live database metrics
              </div>
            </div>

            <TabsContent value="pendingApprovals" className="p-4">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-lg font-semibold">Pending Topics Queue</h3>
                <Link href="/approve-topics">
                  <Button variant="ghost" size="sm" className="text-xs h-7">
                    Open Full Queue
                    <ArrowRight className="w-3.5 h-3.5 ml-1" />
                  </Button>
                </Link>
              </div>
              {isLoadingTopics ? (
                <div className="space-y-4">
                  {Array(3).fill(0).map((_, i) => (
                    <div key={i} className="flex justify-between items-center">
                      <div className="space-y-2">
                        <Skeleton className="h-5 w-48" />
                        <Skeleton className="h-4 w-96" />
                      </div>
                      <Skeleton className="h-10 w-24" />
                    </div>
                  ))}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Topic</TableHead>
                        <TableHead>Course</TableHead>
                        <TableHead>Submitted By</TableHead>
                        <TableHead>Date</TableHead>
                        <TableHead className="text-right">Action</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {pendingTopics.length > 0 ? (
                        pendingTopics.map((topic: PendingTopic) => (
                          <TableRow key={topic.id} className="hover:bg-muted/50">
                            <TableCell>
                              <div>
                                <p className="font-medium text-foreground">{topic.title}</p>
                                <p className="text-sm text-muted-foreground">{(topic.description || "").substring(0, 60)}...</p>
                              </div>
                            </TableCell>
                            <TableCell>
                              <span className="px-2 py-1 bg-accent/10 text-accent text-xs rounded-full border border-accent/20">
                                {topic.course}
                              </span>
                            </TableCell>
                            <TableCell>
                              <div className="flex items-center space-x-2">
                                <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center">
                                  <span className="text-primary font-medium text-sm">
                                    {topic.submittedBy?.firstName?.charAt(0) || ""}
                                    {topic.submittedBy?.lastName?.charAt(0) || ""}
                                  </span>
                                </div>
                                <span>{topic.submittedBy?.firstName} {topic.submittedBy?.lastName}</span>
                              </div>
                            </TableCell>
                            <TableCell className="text-muted-foreground">
                              {new Date(topic.createdAt).toLocaleDateString()}
                            </TableCell>
                            <TableCell className="text-right">
                              <Button
                                variant="default"
                                size="sm"
                                className="bg-secondary hover:bg-secondary/90"
                                onClick={() => openTopicModal(topic)}
                              >
                                Review
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))
                      ) : (
                        <TableRow>
                          <TableCell colSpan={5} className="text-center py-8 text-muted-foreground">
                            No pending topics to approve
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              )}
            </TabsContent>

            <TabsContent value="cohortHealth" className="p-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {(["BCA", "MCA"] as const).map((program) => {
                  const data = overview?.courseBreakdown?.[program];
                  const ghPct = data && data.students > 0
                    ? Math.round((data.githubLinked / data.students) * 100)
                    : 0;
                  return (
                    <Card key={program} className="border border-border/80 shadow-none bg-muted/20">
                      <CardHeader className="pb-2">
                        <div className="flex items-center justify-between">
                          <CardTitle className="text-base font-bold">{program} Program</CardTitle>
                          <Badge variant="outline" className="font-mono text-xs">
                            {data?.students ?? 0} Students
                          </Badge>
                        </div>
                      </CardHeader>
                      <CardContent className="space-y-3 text-sm">
                        <div className="grid grid-cols-3 gap-2 text-center">
                          <div className="p-2 rounded bg-background border border-border/60">
                            <p className="text-xs text-muted-foreground">Teams</p>
                            <p className="font-bold text-base">{data?.groups ?? 0}</p>
                          </div>
                          <div className="p-2 rounded bg-background border border-border/60">
                            <p className="text-xs text-muted-foreground">Projects</p>
                            <p className="font-bold text-base">{data?.projects ?? 0}</p>
                          </div>
                          <div className="p-2 rounded bg-background border border-border/60">
                            <p className="text-xs text-muted-foreground">GitHub Linked</p>
                            <p className="font-bold text-base">{ghPct}%</p>
                          </div>
                        </div>
                        <div className="space-y-1">
                          <div className="flex justify-between text-xs">
                            <span className="text-muted-foreground">Average Project Progress</span>
                            <span className="font-semibold">{data?.avgProgress ?? 0}%</span>
                          </div>
                          <Progress value={data?.avgProgress ?? 0} className="h-2" />
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
              <div className="mt-4 flex justify-end gap-2">
                <Link href="/team-management">
                  <Button variant="outline" size="sm">Open Team Management</Button>
                </Link>
                <Link href="/track-progress">
                  <Button variant="outline" size="sm">Detailed Progress Tracker</Button>
                </Link>
              </div>
            </TabsContent>

            <TabsContent value="projectProgress" className="p-4">
              <Progress3D stats={stats?.projectPhases as any} />
              <div className="mt-4 text-center">
                <Link href="/track-progress">
                  <Button variant="link">View detailed progress</Button>
                </Link>
              </div>
            </TabsContent>
          </Tabs>
        </Card>

        {/* Bottom Two-Column Section */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader className="pb-3 border-b border-border flex flex-row items-center justify-between space-y-0">
              <CardTitle className="text-lg font-semibold">
                {isAdmin ? "University Operations Summary" : "Cohort Status & Department Breakdown"}
              </CardTitle>
              <Link href={isAdmin ? "/system-management" : "/track-progress"}>
                <Button variant="ghost" size="sm" className="h-7 text-xs">
                  Details
                  <ArrowRight className="w-3.5 h-3.5 ml-1" />
                </Button>
              </Link>
            </CardHeader>
            <CardContent className="p-4 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-lg border border-border/70 bg-muted/20">
                  <p className="text-xs text-muted-foreground">Available Open Topics</p>
                  <p className="text-lg font-bold text-foreground mt-0.5">{overview?.availableTopics ?? 0}</p>
                </div>
                <div className="p-3 rounded-lg border border-border/70 bg-muted/20">
                  <p className="text-xs text-muted-foreground">Teams With Mentor</p>
                  <p className="text-lg font-bold text-foreground mt-0.5">
                    {overview?.teamsWithSupervisor ?? 0}/{overview?.totalGroups ?? 0}
                  </p>
                </div>
                <div className="p-3 rounded-lg border border-border/70 bg-muted/20">
                  <p className="text-xs text-muted-foreground">Evaluated Projects</p>
                  <p className="text-lg font-bold text-foreground mt-0.5">
                    {overview?.evaluatedProjects ?? 0} <span className="text-xs font-normal text-muted-foreground">(Avg {overview?.averageScore ?? 0}%)</span>
                  </p>
                </div>
                <div className="p-3 rounded-lg border border-border/70 bg-muted/20">
                  <p className="text-xs text-muted-foreground">GitHub Missing Students</p>
                  <p className="text-lg font-bold text-foreground mt-0.5">{overview?.githubMissingStudents ?? 0}</p>
                </div>
              </div>
              <Progress3D stats={stats?.projectPhases as any} />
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
            <label className="block text-sm font-medium mb-1">Feedback (optional)</label>
            <Textarea
              rows={3}
              className="w-full text-sm"
              placeholder="Add any feedback or suggestions..."
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
            />
          </div>

          <div className="flex space-x-3 justify-end">
            <Button
              variant="outline"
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
              onClick={() => handleTopicAction(selectedTopic.id, 'reject')}
            >
              Reject Topic
            </Button>
            <Button
              variant="default"
              className="bg-secondary hover:bg-secondary/90"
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
            <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400">
              <AlertTriangle className="h-5 w-5" />
              <DialogTitle>Resolve Enrolment Conflict</DialogTitle>
            </div>
            <DialogDescription>
              Multiple students are currently assigned the same enrolment number. Update the enrolment number for the student(s) to resolve the conflict. Their username and login credentials will automatically update.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 my-2">
            {conflicts.map((conflict, idx) => (
              <Card key={conflict.enrollmentNumber} className="border border-border shadow-none">
                <CardHeader className="bg-muted/40 py-2.5 px-4 border-b border-border">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                      Conflict #{idx + 1}
                    </span>
                    <span className="font-mono text-xs font-bold bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20 px-2 py-0.5 rounded">
                      Enrolment: {conflict.enrollmentNumber} ({conflict.count} Students)
                    </span>
                  </div>
                </CardHeader>
                <CardContent className="p-3 space-y-3">
                  {conflict.students.map((student) => (
                    <div key={student.id} className="p-3 rounded-lg border border-border/70 bg-card/60 space-y-2.5">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-sm">
                        <div>
                          <span className="font-semibold text-foreground">{student.firstName} {student.lastName}</span>
                          <span className="text-xs text-muted-foreground ml-2">({student.course || "BCA"})</span>
                          <p className="text-xs text-muted-foreground font-mono">{student.email}</p>
                        </div>
                        <div className="text-right">
                          <span className="inline-block text-xs font-medium px-2 py-0.5 rounded bg-primary/10 text-primary border border-primary/20">
                            {student.projectTeamId ? `Team ${student.projectTeamId}` : (student.groupName || "No Team Assigned")}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 pt-1">
                        <Input
                          placeholder={`Enter new enrolment for ${student.firstName}`}
                          value={newEnrollmentInputs[student.id] ?? ""}
                          onChange={(e) => setNewEnrollmentInputs(prev => ({ ...prev, [student.id]: e.target.value }))}
                          className="font-mono text-sm h-8"
                        />
                        <Button
                          size="sm"
                          className="h-8 text-xs shrink-0"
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
                </CardContent>
              </Card>
            ))}
          </div>

          <DialogFooter className="pt-2">
            <Button variant="outline" onClick={() => setIsConflictModalOpen(false)}>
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

// Helper functions for activity icons
function getActivityIcon(type: string) {
  switch (type) {
    case 'topic_submitted':
      return <CheckSquare className="w-5 h-5 text-primary" />;
    case 'topic_selected':
      return <Users className="w-5 h-5 text-secondary" />;
    case 'deadline':
      return <Bell className="w-5 h-5 text-accent" />;
    case 'warning':
      return <AlertCircle className="w-5 h-5 text-destructive" />;
    default:
      return <Bell className="w-5 h-5 text-muted-foreground" />;
  }
}

function getActivityIconBgColor(type: string) {
  switch (type) {
    case 'topic_submitted':
      return 'bg-primary/10';
    case 'topic_selected':
      return 'bg-secondary/10';
    case 'deadline':
      return 'bg-accent/10';
    case 'warning':
      return 'bg-destructive/10';
    default:
      return 'bg-muted';
  }
}
