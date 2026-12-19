import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ProjectTopic } from "@shared/schema";
import { formatDistanceToNow } from "date-fns";
import { ChevronDown, ChevronUp, Check, X } from "lucide-react";

export interface ITopicCardProps {
  topic: ProjectTopic;
  onApprove?: (id: number) => void;
  onReject?: (id: number) => void;
  onSelect?: (id: number) => void;
  isStudent?: boolean;
  isCoordinator?: boolean;
  hideSupervisor?: boolean;
}

/**
 * TopicCard renders an individual project topic with expandable description,
 * tonal metadata pills, and role-appropriate Material You pill actions.
 */
export default function TopicCard({
  topic,
  onApprove,
  onReject,
  onSelect,
  isStudent = false,
  isCoordinator = false,
  hideSupervisor = false,
}: ITopicCardProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const timeAgo = formatDistanceToNow(new Date(topic.createdAt), { addSuffix: true });

  return (
    <Card
      onClick={() => setIsExpanded(!isExpanded)}
      className={`h-full flex flex-col cursor-pointer transition-all duration-300 ease-md hover:scale-[1.01] hover:shadow-md ${
        isExpanded ? "ring-2 ring-md-primary/40 shadow-md" : ""
      }`}
      role="button"
      tabIndex={0}
      aria-expanded={isExpanded}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          setIsExpanded(!isExpanded);
        }
      }}
    >
      <CardHeader className="pb-3">
        <div className="flex items-center gap-2 flex-wrap mb-2">
          {topic.topicCode && (
            <Badge className="font-mono font-medium">
              {topic.topicCode}
            </Badge>
          )}
          {topic.course && (
            <Badge variant="secondary">
              {topic.course}
            </Badge>
          )}
          {topic.projectType && (
            <Badge variant="outline">
              {topic.projectType}
            </Badge>
          )}
        </div>
        <CardTitle className="text-lg font-medium leading-snug text-md-on-surface">
          {topic.title}
        </CardTitle>
      </CardHeader>

      <CardContent className="flex-1 flex flex-col gap-4 pt-0">
        <div>
          <p
            className={`text-sm text-md-on-surface-variant transition-all duration-200 ease-md ${
              isExpanded ? "whitespace-pre-line text-md-on-surface leading-relaxed" : "line-clamp-3 leading-relaxed"
            }`}
          >
            {topic.description}
          </p>
          {topic.description && topic.description.length > 120 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setIsExpanded(!isExpanded);
              }}
              className="text-xs text-md-primary font-medium hover:underline inline-flex items-center gap-1 mt-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-md-primary rounded-full px-1"
            >
              {isExpanded ? (
                <>
                  <span>Show less</span>
                  <ChevronUp className="h-3.5 w-3.5 shrink-0" />
                </>
              ) : (
                <>
                  <span>Read full description</span>
                  <ChevronDown className="h-3.5 w-3.5 shrink-0" />
                </>
              )}
            </button>
          )}
        </div>

        <div className="pt-3 border-t border-md-outline-variant/50 text-xs space-y-2">
          <p className="text-[11px] text-md-on-surface-variant font-medium uppercase tracking-[0.04em]">
            Technologies
          </p>
          <div className="flex flex-wrap gap-1.5">
            {topic.technology ? (
              topic.technology.includes(",") || topic.technology.includes("/") || topic.technology.includes(";") ? (
                topic.technology
                  .split(/[,/|;]+/)
                  .map((t) => t.trim())
                  .filter(Boolean)
                  .map((tech, idx) => (
                    <span
                      key={idx}
                      className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-md-surface-container-low text-md-on-surface"
                    >
                      {tech}
                    </span>
                  ))
              ) : (
                <span className="font-medium text-xs text-md-on-surface break-words">{topic.technology}</span>
              )
            ) : (
              <span className="text-md-on-surface-variant italic text-xs">General</span>
            )}
          </div>
        </div>

        <div className="mt-auto grid grid-cols-2 gap-3 text-xs pt-3 border-t border-md-outline-variant/50">
          {!hideSupervisor && (
            <div className="min-w-0">
              <p className="text-[11px] text-md-on-surface-variant">Supervisor</p>
              <p className="font-medium text-md-on-surface truncate mt-0.5">
                {topic.submittedBy
                  ? `${topic.submittedBy.prefix ? topic.submittedBy.prefix + " " : ""}${topic.submittedBy.firstName} ${topic.submittedBy.lastName || ""}`.trim()
                  : topic.submittedById
                    ? `Faculty ID: ${topic.submittedById}`
                    : "Supervisor"}
              </p>
            </div>
          )}
          <div className="min-w-0">
            <p className="text-[11px] text-md-on-surface-variant">Submitted</p>
            <p className="font-medium text-md-on-surface truncate mt-0.5">{timeAgo}</p>
          </div>
          <div>
            <p className="text-[11px] text-md-on-surface-variant mb-1">Status</p>
            {topic.status === "pending" && (
              <Badge variant="secondary">Pending</Badge>
            )}
            {topic.status === "approved" && (
              <Badge variant="teal">Approved</Badge>
            )}
            {topic.status === "rejected" && (
              <Badge variant="destructive">Rejected</Badge>
            )}
          </div>
        </div>
      </CardContent>

      {((isCoordinator && topic.status === "pending") || (isStudent && topic.status === "approved")) && (
        <CardFooter className="pt-2 mt-auto">
          {isCoordinator && topic.status === "pending" && (
            <div className="flex gap-2.5 w-full">
              <Button
                variant="outline"
                size="sm"
                className="flex-1 gap-1.5 border-md-error/60 text-md-error hover:bg-md-error/10"
                onClick={(e) => {
                  e.stopPropagation();
                  onReject && onReject(topic.id);
                }}
              >
                <X className="h-3.5 w-3.5 shrink-0" />
                Reject
              </Button>
              <Button
                variant="default"
                size="sm"
                className="flex-1 gap-1.5"
                onClick={(e) => {
                  e.stopPropagation();
                  onApprove && onApprove(topic.id);
                }}
              >
                <Check className="h-3.5 w-3.5 shrink-0" />
                Approve
              </Button>
            </div>
          )}

          {isStudent && topic.status === "approved" && (
            <Button
              variant="default"
              size="sm"
              className="w-full"
              onClick={(e) => {
                e.stopPropagation();
                onSelect && onSelect(topic.id);
              }}
            >
              Select Topic
            </Button>
          )}
        </CardFooter>
      )}
    </Card>
  );
}
