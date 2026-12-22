import { useAuth } from "@/hooks/use-auth";
import { Link, useLocation } from "wouter";
import { UserRole } from "@shared/schema";
import { cn } from "@/lib/utils";
import {
  Home,
  FileText,
  CheckCircle,
  BarChart2,
  Users,
  Settings,
  LogOut,
  BookOpen,
  Bell,
  ClipboardCheck,
  Database,
  FolderCog,
  Users2,
  GraduationCap,
  GitBranch
} from "lucide-react";

export default function Sidebar({ isOpen, onClose }: { isOpen: boolean; onClose?: () => void }) {
  const { user, logoutMutation } = useAuth();
  const [location] = useLocation();

  const userInitials = user
    ? `${user.firstName.charAt(0)}${user.lastName.charAt(0)}`
    : "NA";

  const handleLogout = () => {
    logoutMutation.mutate();
  };

  const linkClass = (path: string) => {
    const isActive = location === path;
    return cn(
      "relative flex items-center gap-3 mx-3 px-4 py-3 min-h-[44px] rounded-full text-sm tracking-[0.01em] transition-all duration-300 ease-md active:scale-95",
      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-md-primary focus-visible:ring-offset-2 focus-visible:ring-offset-md-surface-container",
      isActive
        ? "bg-md-secondary-container text-md-on-secondary-container font-medium shadow-sm"
        : "text-md-on-surface-variant font-normal hover:bg-md-primary/10 hover:text-md-on-surface"
    );
  };

  const displayRole = (role: string) => {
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
  };

  const isMobile = typeof window !== "undefined" && window.innerWidth < 768;

  return (
    <aside
      className={cn(
        "flex flex-col w-64 shrink-0 h-full fixed inset-y-0 left-0 md:static z-40 transition-transform duration-300 ease-md md:translate-x-0",
        "bg-md-surface-container text-md-on-surface border-r border-md-outline-variant/40 shadow-sm md:shadow-none",
        isOpen ? "translate-x-0" : "-translate-x-full"
      )}
    >
      <div className="p-5 pb-4">
        <div className="flex items-center space-x-3">
          <div className="w-11 h-11 shrink-0 rounded-2xl bg-md-primary text-md-on-primary flex items-center justify-center shadow-sm">
            <span className="font-bold text-base tracking-tight">IU</span>
          </div>
          <div className="min-w-0">
            <h1 className="font-medium text-md-on-surface text-lg tracking-tight truncate">IU-APMP</h1>
            <p className="text-xs font-normal text-md-on-surface-variant truncate">
              {import.meta.env.VITE_INSTITUTION_NAME || "Integral University APMP"}
            </p>
          </div>
        </div>
      </div>

      {user && (
        <div className="mx-3 mb-2 p-3.5 rounded-3xl bg-md-surface-container-low">
          <div className="flex items-center space-x-3">
            <div className="w-11 h-11 shrink-0 rounded-full bg-md-primary-container text-md-on-primary-container flex items-center justify-center">
              <span className="text-xs font-medium">{userInitials}</span>
            </div>
            <div className="min-w-0">
              <p className="font-medium text-sm tracking-tight text-md-on-surface truncate">
                {`${user.firstName} ${user.lastName}`}
              </p>
              <span className="inline-flex items-center mt-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-md-secondary-container text-md-on-secondary-container">
                {displayRole(user.role)}
              </span>
            </div>
          </div>
        </div>
      )}

      <nav className="flex-1 overflow-y-auto overflow-x-hidden py-4 space-y-1">
        <div className="px-6 mb-2 text-xs font-medium uppercase tracking-[0.06em] text-md-on-surface-variant">
          Navigation
        </div>

        <Link href="/" onClick={isMobile ? onClose : undefined} className={linkClass("/")}>
          <Home className="w-4 h-4 shrink-0" />
          <span>Dashboard</span>
        </Link>

        <Link href="/projects" onClick={isMobile ? onClose : undefined} className={linkClass("/projects")}>
          <FileText className="w-4 h-4 shrink-0" />
          <span>Projects</span>
        </Link>

        {user?.role === UserRole.STUDENT && (
          <>
            <Link href="/student-topics" onClick={isMobile ? onClose : undefined} className={linkClass("/student-topics")}>
              <BookOpen className="w-4 h-4 shrink-0" />
              <span>Topics</span>
            </Link>
            <Link href="/student-groups" onClick={isMobile ? onClose : undefined} className={linkClass("/student-groups")}>
              <Users className="w-4 h-4 shrink-0" />
              <span>Project Teams</span>
            </Link>
          </>
        )}

        {user?.role === UserRole.SUPERVISOR && (
          <>
            <Link href="/topics" onClick={isMobile ? onClose : undefined} className={linkClass("/topics")}>
              <FileText className="w-4 h-4 shrink-0" />
              <span>Topics</span>
            </Link>
            <Link href="/supervisor-evaluations" onClick={isMobile ? onClose : undefined} className={linkClass("/supervisor-evaluations")}>
              <ClipboardCheck className="w-4 h-4 shrink-0" />
              <span>Evaluations</span>
            </Link>
          </>
        )}

        {(user?.role === UserRole.COORDINATOR || user?.role === UserRole.ADMIN) && (
          <Link href="/approve-topics" onClick={isMobile ? onClose : undefined} className={linkClass("/approve-topics")}>
            <CheckCircle className="w-4 h-4 shrink-0" />
            <span>Approve Topics</span>
          </Link>
        )}

        {(user?.role === UserRole.COORDINATOR || user?.role === UserRole.ADMIN) && (
          <Link href="/track-progress" onClick={isMobile ? onClose : undefined} className={linkClass("/track-progress")}>
            <BarChart2 className="w-4 h-4 shrink-0" />
            <span>Track Progress</span>
          </Link>
        )}

        {(user?.role === UserRole.COORDINATOR || user?.role === UserRole.ADMIN) && (
          <>
            <div className="px-6 pt-5 pb-2 text-xs font-medium uppercase tracking-[0.06em] text-md-on-surface-variant">
              Management
            </div>

            <Link href="/manage-project" onClick={isMobile ? onClose : undefined} className={linkClass("/manage-project")}>
              <FolderCog className="w-4 h-4 shrink-0" />
              <span>Project Management</span>
            </Link>

            <Link href="/user-management" onClick={isMobile ? onClose : undefined} className={linkClass("/user-management")}>
              <Users className="w-4 h-4 shrink-0" />
              <span>User Management</span>
            </Link>

            <Link href="/team-management" onClick={isMobile ? onClose : undefined} className={linkClass("/team-management")}>
              <Users2 className="w-4 h-4 shrink-0" />
              <span>Team Management</span>
            </Link>

            <Link href="/supervisor-management" onClick={isMobile ? onClose : undefined} className={linkClass("/supervisor-management")}>
              <GraduationCap className="w-4 h-4 shrink-0" />
              <span>Supervisor Management</span>
            </Link>

            <Link href="/git-repositories" onClick={isMobile ? onClose : undefined} className={linkClass("/git-repositories")}>
              <GitBranch className="w-4 h-4 shrink-0" />
              <span>Git Repositories</span>
            </Link>

            {user?.role === UserRole.ADMIN && (
              <Link href="/system-management" onClick={isMobile ? onClose : undefined} className={linkClass("/system-management")}>
                <Database className="w-4 h-4 shrink-0" />
                <span>System Management</span>
              </Link>
            )}
          </>
        )}

        <Link href="/settings" onClick={isMobile ? onClose : undefined} className={linkClass("/settings")}>
          <Settings className="w-4 h-4 shrink-0" />
          <span>Account Setting</span>
        </Link>

        <Link href="/notifications" onClick={isMobile ? onClose : undefined} className={linkClass("/notifications")}>
          <Bell className="w-4 h-4 shrink-0" />
          <span>Notifications</span>
        </Link>
      </nav>

      <div className="p-3 pt-2 border-t border-md-outline-variant/40">
        <button
          onClick={handleLogout}
          className="w-full flex items-center gap-3 px-4 py-3 min-h-[44px] rounded-full border border-md-outline/50 bg-transparent text-sm font-medium text-md-on-surface-variant hover:bg-md-error-container hover:text-md-on-error-container hover:border-transparent active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-md-primary focus-visible:ring-offset-2 focus-visible:ring-offset-md-surface-container transition-all duration-300 ease-md disabled:opacity-50 disabled:cursor-not-allowed"
          disabled={logoutMutation.isPending}
        >
          <LogOut className="w-4 h-4 shrink-0" />
          <span>{logoutMutation.isPending ? "Logging out..." : "Logout"}</span>
        </button>
      </div>
    </aside>
  );
}
