import { useAuth } from "@/hooks/use-auth";
import { Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { useIsFetching, useIsMutating } from "@tanstack/react-query";
import { ThemeToggle } from "@/components/theme-toggle";
import { NotificationDropdown } from "@/components/notifications/notification-dropdown";
import { useCourseFilter } from "@/hooks/course-filter-context";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { UserRole } from "@shared/schema";
import { ContextPill } from "./context-pill";

type HeaderProps = {
  onToggleSidebar: () => void;
};

export default function Header({ onToggleSidebar }: HeaderProps) {
  const { user } = useAuth();
  const [location] = useLocation();
  const [title, setTitle] = useState("Dashboard");
  const { courseFilter, setCourseFilter } = useCourseFilter();
  const isFetching = useIsFetching();
  const isMutating = useIsMutating();
  const isIdle = isFetching === 0 && isMutating === 0;

  useEffect(() => {
    switch (location) {
      case "/":
        setTitle("Dashboard");
        break;
      case "/projects":
        setTitle("Projects");
        break;
      case "/student-topics":
        setTitle("Available Topics");
        break;
      case "/approve-topics":
        setTitle("Approve Topics");
        break;
      case "/track-progress":
        setTitle("Track Progress");
        break;
      case "/user-management":
        setTitle("User Management");
        break;
      case "/team-management":
        setTitle("Team Management");
        break;
      case "/supervisor-management":
        setTitle("Supervisor Management");
        break;
      case "/git-repositories":
        setTitle("Git Repositories");
        break;
      case "/settings":
        setTitle("Settings");
        break;
      default:
        setTitle("Dashboard");
    }
  }, [location]);

  const userInitials = user
    ? `${user.firstName.charAt(0)}${user.lastName.charAt(0)}`
    : "NA";

  return (
    <header className="sticky top-0 z-20 shrink-0 border-b border-md-outline-variant/50 bg-md-surface/80 backdrop-blur-md transition-colors duration-300 ease-md">
      <div className="flex items-center justify-between gap-3 px-4 md:px-6 lg:px-8 py-3 min-w-0 relative">
        <div className="flex items-center space-x-3 md:space-x-4 min-w-0">
          <Button
            variant="ghost"
            size="icon"
            onClick={onToggleSidebar}
            aria-label="Toggle navigation menu"
            className="md:hidden shrink-0 h-11 w-11 rounded-full text-md-on-surface hover:bg-md-primary/10 hover:text-md-primary"
          >
            <Menu className="w-5 h-5" />
          </Button>
          <div className="md:hidden flex items-center space-x-2.5 min-w-0">
            <div className="w-10 h-10 shrink-0 rounded-2xl bg-md-primary text-md-on-primary font-medium flex items-center justify-center shadow-sm">
              <span className="font-bold text-sm tracking-tight">IU</span>
            </div>
            <span className="font-medium tracking-tight text-md-on-surface truncate">IU-APMP</span>
          </div>
          <div className="hidden md:block min-w-0">
            <h2 className="text-xl md:text-2xl font-medium tracking-[-0.01em] text-md-on-surface truncate">
              {title}
            </h2>
          </div>
        </div>

        <div className="flex-1 flex justify-center pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 z-30 px-2">
          <ContextPill />
        </div>

        <div className="flex items-center space-x-2.5 relative z-10 shrink-0">
          {isIdle && (
            <div className="hidden xl:inline-flex items-center gap-2 px-3.5 h-9 rounded-full bg-md-surface-container-low text-md-on-surface-variant">
              <span className="inline-block w-2 h-2 rounded-full bg-md-tertiary shrink-0" aria-hidden="true" />
              <span className="text-xs font-medium tracking-[0.01em]">Idle</span>
            </div>
          )}

          {user && [UserRole.ADMIN, UserRole.COORDINATOR, UserRole.SUPERVISOR].includes(user.role as UserRole) && (
            <div className="mr-0.5 sm:mr-1">
              <Select value={courseFilter} onValueChange={(v: any) => setCourseFilter(v)}>
                <SelectTrigger className="rounded-full border border-md-outline/50 bg-md-surface-container-low w-[120px] sm:w-[136px] h-10 px-4 text-xs font-medium text-md-on-surface transition-all duration-300 ease-md hover:bg-md-primary/10 hover:border-md-primary focus:ring-2 focus:ring-md-primary focus:ring-offset-2 focus:ring-offset-md-surface">
                  <SelectValue placeholder="Course" />
                </SelectTrigger>
                <SelectContent className="rounded-2xl border-0 bg-md-surface-container shadow-lg text-md-on-surface text-xs font-medium">
                  <SelectItem value="all" className="rounded-xl focus:bg-md-secondary-container focus:text-md-on-secondary-container">All Courses</SelectItem>
                  <SelectItem value="BCA" className="rounded-xl focus:bg-md-secondary-container focus:text-md-on-secondary-container">BCA</SelectItem>
                  <SelectItem value="MCA" className="rounded-xl focus:bg-md-secondary-container focus:text-md-on-secondary-container">MCA</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}

          <ThemeToggle />
          <NotificationDropdown />

          <div className="md:hidden shrink-0">
            <div className="w-10 h-10 rounded-full bg-md-secondary-container text-md-on-secondary-container flex items-center justify-center shadow-sm">
              <span className="font-medium text-xs">{userInitials}</span>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
