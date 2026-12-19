import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { ProjectTopic, StudentProject, User } from "@shared/schema";
import { formatDistanceToNow } from "date-fns";
import { GitHubBadge } from "@/components/github-badge";

type ProjectTableProps = {
  projects: (StudentProject & {
    topic: ProjectTopic | null;
    student?: User;
    supervisor?: User;
  })[];
  onViewDetails?: (id: number) => void;
};

export default function ProjectTable({ projects, onViewDetails }: ProjectTableProps) {
  return (
    <div className="rounded-3xl bg-md-surface-container-low p-2 overflow-hidden">
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>Project Topic</TableHead>
            <TableHead>Student</TableHead>
            <TableHead>Enrollment #</TableHead>
            <TableHead>Supervisor</TableHead>
            <TableHead>Technology</TableHead>
            <TableHead>Progress</TableHead>
            <TableHead>Started</TableHead>
            <TableHead className="text-right">Action</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {projects.map((project) => (
            <TableRow key={project.id}>
              <TableCell className="font-medium">
                <div>
                  <p className="text-md-on-surface">{project.topic?.title || "Unknown Topic"}</p>
                  <p className="text-xs text-md-on-surface-variant mt-0.5 line-clamp-1">
                    {project.topic?.description?.substring(0, 60)}...
                  </p>
                </div>
              </TableCell>
              <TableCell>
                {project.student ? (
                  <div className="flex items-center space-x-2.5">
                    <div className="w-9 h-9 rounded-full bg-md-primary-container text-md-on-primary-container flex items-center justify-center shrink-0">
                      <span className="font-medium text-xs">
                        {project.student.firstName.charAt(0)}
                        {project.student.lastName.charAt(0)}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <p className="font-medium text-md-on-surface truncate">
                        {`${project.student.firstName} ${project.student.lastName}`}
                      </p>
                      {project.student.mobile && (
                        <p className="text-[11px] font-mono text-md-on-surface-variant">
                          {project.student.mobile}
                        </p>
                      )}
                      <div className="mt-1">
                        <GitHubBadge
                          compact
                          githubUsername={project.student.githubUsername}
                          githubProfileUrl={project.student.githubProfileUrl}
                          githubRepoUrl={project.student.githubRepoUrl}
                          showRepo
                        />
                      </div>
                    </div>
                  </div>
                ) : (
                  <span className="text-md-on-surface-variant">Unknown Student</span>
                )}
              </TableCell>
              <TableCell className="font-mono text-xs text-md-on-surface-variant">
                {project.student?.enrollmentNumber || "N/A"}
              </TableCell>
              <TableCell>
                {(() => {
                  const supervisor = project.supervisor || project.topic?.submittedBy;
                  if (!supervisor) {
                    return <span className="text-md-on-surface-variant text-xs">Not Assigned</span>;
                  }
                  const name = `${supervisor.prefix ? `${supervisor.prefix} ` : ""}${supervisor.firstName} ${supervisor.lastName}`.trim();
                  return (
                    <div className="flex items-center space-x-2.5">
                      <div className="w-9 h-9 rounded-full bg-md-tertiary-container text-md-on-tertiary-container flex items-center justify-center text-xs font-medium shrink-0">
                        {supervisor.firstName?.charAt(0) || ""}
                        {supervisor.lastName?.charAt(0) || ""}
                      </div>
                      <div className="min-w-0">
                        <p className="font-medium text-sm text-md-on-surface truncate">{name}</p>
                        {supervisor.department && (
                          <p className="text-[11px] text-md-on-surface-variant truncate">
                            {supervisor.department}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })()}
              </TableCell>
              <TableCell className="text-md-on-surface-variant">
                {project.topic?.technology || "Unknown"}
              </TableCell>
              <TableCell>
                <div className="flex items-center gap-2.5 min-w-[120px]">
                  <Progress value={project.progress} className="h-2 flex-1 max-w-[100px]" />
                  <span className="text-xs font-medium tabular-nums text-md-on-surface">
                    {project.progress}%
                  </span>
                </div>
              </TableCell>
              <TableCell className="text-xs text-md-on-surface-variant whitespace-nowrap">
                {formatDistanceToNow(new Date(project.createdAt), { addSuffix: true })}
              </TableCell>
              <TableCell className="text-right">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => onViewDetails && onViewDetails(project.id)}
                >
                  View Details
                </Button>
              </TableCell>
            </TableRow>
          ))}

          {projects.length === 0 && (
            <TableRow>
              <TableCell colSpan={8} className="text-center h-24 text-md-on-surface-variant">
                No projects found
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </div>
  );
}
