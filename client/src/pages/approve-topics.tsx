import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { UseQueryOptions } from "@tanstack/react-query";
import MainLayout from "@/components/layout/main-layout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import Modal from "@/components/ui/modal";
import { Skeleton } from "@/components/ui/skeleton";
import { CheckCircle, XCircle, Search, Trash2, FileSpreadsheet, Plus, GraduationCap, Loader2, BookOpen } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { ProjectTopic, UserRole, User } from "@shared/schema";
import { useAuth } from "@/hooks/use-auth";
import { useCourseFilter } from "@/hooks/course-filter-context";
import { TopicBulkOnboardingModal } from "@/components/admin/topic-bulk-onboarding-modal";
import { filterBySearchQuery, createSearchDocument } from "@/lib/search-index";

export default function ApproveTopics() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [selectedTopic, setSelectedTopic] = useState<ProjectTopic | null>(null);
  const [selectedTopics, setSelectedTopics] = useState<Set<number>>(new Set());
  const [isTopicModalOpen, setIsTopicModalOpen] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [isBulkTopicModalOpen, setIsBulkTopicModalOpen] = useState(false);

  // Add Direct Topic Modal State for Admin & Coordinator
  const [isAddTopicModalOpen, setIsAddTopicModalOpen] = useState(false);
  const [newTopicTitle, setNewTopicTitle] = useState("");
  const [newTopicDescription, setNewTopicDescription] = useState("");
  const [newTopicTech, setNewTopicTech] = useState("");
  const [newTopicType, setNewTopicType] = useState("Web Application");
  const [newTopicCourse, setNewTopicCourse] = useState("BCA");
  const [newTopicComplexity, setNewTopicComplexity] = useState("Medium");
  const [newTopicFacultyId, setNewTopicFacultyId] = useState("");

  const { courseFilter, getCourseQuery } = useCourseFilter();

  // Fetch list of supervisors for faculty selection
  const { data: supervisors = [] } = useQuery<User[]>({
    queryKey: ["/api/supervisors"],
    enabled: !!user && (user.role === UserRole.COORDINATOR || user.role === UserRole.ADMIN),
  });

  const { data: pendingTopics = [], isLoading } = useQuery<ProjectTopic[]>({
    queryKey: [`/api/topics/pending${getCourseQuery() ? `?${getCourseQuery()}` : ''}`],
    enabled: !!user && (user.role === UserRole.COORDINATOR || user.role === UserRole.ADMIN),
    onSuccess: (data: ProjectTopic[]) => {
      console.log('Received pending topics:', data);
    }
  } as UseQueryOptions<ProjectTopic[]>);

  const { data: approvedTopics = [], isLoading: isLoadingApproved } = useQuery<ProjectTopic[]>({
    queryKey: [`/api/topics/approved${getCourseQuery() ? `?${getCourseQuery()}&` : '?'}limit=all`],
    enabled: !!user && (user.role === UserRole.COORDINATOR || user.role === UserRole.ADMIN),
    queryFn: async () => {
      const response = await apiRequest("GET", `/api/topics/approved${getCourseQuery() ? `?${getCourseQuery()}&` : '?'}limit=all`);
      const data = await response.json();
      return data.data || data;
    },
    onSuccess: (data: ProjectTopic[]) => {
      console.log('Received approved topics:', data);
    }
  } as UseQueryOptions<ProjectTopic[]>);

  const { data: rejectedTopics = [], isLoading: isLoadingRejected } = useQuery<ProjectTopic[]>({
    queryKey: [`/api/topics/rejected${getCourseQuery() ? `?${getCourseQuery()}` : ''}`],
    enabled: !!user && (user.role === UserRole.COORDINATOR || user.role === UserRole.ADMIN),
    onSuccess: (data: ProjectTopic[]) => {
      console.log('Received rejected topics:', data);
    }
  } as UseQueryOptions<ProjectTopic[]>);

  const approveMutation = useMutation({
    mutationFn: async (topicId: number) => {
      await apiRequest("POST", `/api/topics/${topicId}/approve`, { feedback });
    },
    onMutate: async (topicId: number) => {
      // Cancel outgoing refetches so they don't overwrite our optimistic update
      await queryClient.cancelQueries({ queryKey: ["/api/topics/pending"] });
      await queryClient.cancelQueries({ queryKey: ["/api/topics/approved"] });

      // Snapshot previous values for rollback
      const previousPending = queryClient.getQueryData<ProjectTopic[]>(["/api/topics/pending"]);
      const previousApproved = queryClient.getQueryData<ProjectTopic[]>(["/api/topics/approved"]);

      // Optimistically remove from pending
      queryClient.setQueryData<ProjectTopic[]>(
        ["/api/topics/pending"],
        (old) => old?.filter((t) => t.id !== topicId) ?? []
      );

      // Optimistically add to approved
      const approvedTopic = previousPending?.find((t) => t.id === topicId);
      if (approvedTopic) {
        queryClient.setQueryData<ProjectTopic[]>(
          ["/api/topics/approved"],
          (old) => [...(old ?? []), { ...approvedTopic, status: "approved" }]
        );
      }

      return { previousPending, previousApproved };
    },
    onSuccess: () => {
      toast({
        title: "Topic approved successfully",
        description: "The topic has been approved and is now available for students to select.",
      });
      closeTopicModal();
      queryClient.invalidateQueries({
        predicate: (query) => {
          const key = query.queryKey[0];
          return typeof key === 'string' && key.startsWith('/api/topics');
        },
      });
    },
    onError: (error: Error, _topicId, context) => {
      // Rollback to snapshots on failure
      if (context?.previousPending) {
        queryClient.setQueryData(["/api/topics/pending"], context.previousPending);
      }
      if (context?.previousApproved) {
        queryClient.setQueryData(["/api/topics/approved"], context.previousApproved);
      }
      toast({
        title: "Failed to approve topic",
        description: error.message,
        variant: "destructive",
      });
    }
  });

  const rejectMutation = useMutation({
    mutationFn: async (topicId: number) => {
      await apiRequest("POST", `/api/topics/${topicId}/reject`, { feedback });
    },
    onMutate: async (topicId: number) => {
      await queryClient.cancelQueries({ queryKey: ["/api/topics/pending"] });
      await queryClient.cancelQueries({ queryKey: ["/api/topics/rejected"] });

      const previousPending = queryClient.getQueryData<ProjectTopic[]>(["/api/topics/pending"]);
      const previousRejected = queryClient.getQueryData<ProjectTopic[]>(["/api/topics/rejected"]);

      // Optimistically remove from pending
      queryClient.setQueryData<ProjectTopic[]>(
        ["/api/topics/pending"],
        (old) => old?.filter((t) => t.id !== topicId) ?? []
      );

      // Optimistically add to rejected
      const rejectedTopic = previousPending?.find((t) => t.id === topicId);
      if (rejectedTopic) {
        queryClient.setQueryData<ProjectTopic[]>(
          ["/api/topics/rejected"],
          (old) => [...(old ?? []), { ...rejectedTopic, status: "rejected", feedback }]
        );
      }

      return { previousPending, previousRejected };
    },
    onSuccess: () => {
      toast({
        title: "Topic rejected",
        description: "The topic has been rejected.",
      });
      closeTopicModal();
      queryClient.invalidateQueries({
        predicate: (query) => {
          const key = query.queryKey[0];
          return typeof key === 'string' && key.startsWith('/api/topics');
        },
      });
    },
    onError: (error: Error, _topicId, context) => {
      if (context?.previousPending) {
        queryClient.setQueryData(["/api/topics/pending"], context.previousPending);
      }
      if (context?.previousRejected) {
        queryClient.setQueryData(["/api/topics/rejected"], context.previousRejected);
      }
      toast({
        title: "Failed to reject topic",
        description: error.message,
        variant: "destructive",
      });
    }
  });

  const deleteMutation = useMutation({
    mutationFn: async (topicIds: number[]) => {
      await Promise.all(
        topicIds.map(id => apiRequest("DELETE", `/api/topics/${id}`))
      );
    },
    onSuccess: () => {
      toast({
        title: "Topics deleted successfully",
        description: "The selected topics have been deleted.",
      });
      setSelectedTopics(new Set());
      queryClient.invalidateQueries({
        predicate: (query) => {
          const key = query.queryKey[0];
          return typeof key === 'string' && key.startsWith('/api/topics');
        },
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Failed to delete topics",
        description: error.message,
        variant: "destructive",
      });
    }
  });

  const openTopicModal = (topic: ProjectTopic) => {
    setSelectedTopic(topic);
    setFeedback("");
    setIsTopicModalOpen(true);
  };

  const closeTopicModal = () => {
    setIsTopicModalOpen(false);
    setSelectedTopic(null);
    setFeedback("");
  };

  const handleApprove = () => {
    if (selectedTopic) {
      approveMutation.mutate(selectedTopic.id);
    }
  };

  const handleReject = () => {
    if (selectedTopic) {
      rejectMutation.mutate(selectedTopic.id);
    }
  };

  const handleTopicSelect = (topicId: number, checked: boolean) => {
    const newSelected = new Set(selectedTopics);
    if (checked) {
      newSelected.add(topicId);
    } else {
      newSelected.delete(topicId);
    }
    setSelectedTopics(newSelected);
  };

  const handleDeleteSelected = () => {
    if (selectedTopics.size === 0) return;
    if (window.confirm(`Are you sure you want to delete ${selectedTopics.size} selected topic(s)? This action cannot be undone.`)) {
      deleteMutation.mutate(Array.from(selectedTopics));
    }
  };

  const createDirectTopicMutation = useMutation({
    mutationFn: async (data: {
      title: string;
      description?: string;
      technology: string;
      projectType: string;
      course: string;
      estimatedComplexity: string;
      facultyId: number;
    }) => {
      const res = await apiRequest("POST", "/api/topics/direct", data);
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.message || "Failed to create topic");
      }
      return res.json();
    },
    onSuccess: () => {
      toast({
        title: "Topic Created & Approved",
        description: "The topic was successfully created, approved, and assigned to the selected faculty.",
      });
      setIsAddTopicModalOpen(false);
      setNewTopicTitle("");
      setNewTopicDescription("");
      setNewTopicTech("");
      setNewTopicFacultyId("");
      queryClient.invalidateQueries({
        predicate: (query) => {
          const key = query.queryKey[0];
          return typeof key === "string" && key.startsWith("/api/topics");
        },
      });
    },
    onError: (err: Error) => {
      toast({
        title: "Failed to create topic",
        description: err.message,
        variant: "destructive",
      });
    },
  });

  const handleCreateTopicSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTopicTitle.trim()) {
      toast({ title: "Validation Error", description: "Topic title is required", variant: "destructive" });
      return;
    }
    if (!newTopicTech.trim()) {
      toast({ title: "Validation Error", description: "Required technologies are required", variant: "destructive" });
      return;
    }
    if (!newTopicFacultyId) {
      toast({ title: "Validation Error", description: "Please select a faculty member to assign", variant: "destructive" });
      return;
    }

    createDirectTopicMutation.mutate({
      title: newTopicTitle.trim(),
      description: newTopicDescription.trim() || undefined,
      technology: newTopicTech.trim(),
      projectType: newTopicType,
      course: newTopicCourse,
      estimatedComplexity: newTopicComplexity,
      facultyId: Number(newTopicFacultyId),
    });
  };

  const filterTopics = (topics: ProjectTopic[]) => {
    return filterBySearchQuery(topics, searchQuery, topic =>
      createSearchDocument(
        topic.title,
        topic.description,
        topic.topicCode,
        topic.technology,
        topic.course,
        topic.submittedBy?.prefix,
        topic.submittedBy?.firstName,
        topic.submittedBy?.lastName
      )
    );
  };

  const filteredPending = filterTopics(pendingTopics);
  const filteredApproved = filterTopics(approvedTopics);
  const filteredRejected = filterTopics(rejectedTopics);

  if (!user || (user.role !== UserRole.COORDINATOR && user.role !== UserRole.ADMIN)) {
    return (
      <MainLayout>
        <div className="flex items-center justify-center h-full">
          <Card className="w-full max-w-md">
            <CardHeader>
              <CardTitle>Access Denied</CardTitle>
              <CardDescription>
                You don't have permission to access this page.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-center text-muted-foreground">
                This page is only accessible to coordinators and administrators.
              </p>
            </CardContent>
          </Card>
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground mb-1">Topic Approval</h1>
          <p className="text-muted-foreground">Review and manage project topics submitted by faculty members</p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            onClick={() => setIsAddTopicModalOpen(true)}
            className="gap-1.5 bg-primary hover:bg-primary/90 text-primary-foreground shadow-sm"
          >
            <Plus className="h-4 w-4" />
            <span>Add Topic</span>
          </Button>
          <Button
            onClick={() => setIsBulkTopicModalOpen(true)}
            className="gap-1.5 bg-purple-600 hover:bg-purple-700 text-white shadow-sm"
          >
            <FileSpreadsheet className="h-4 w-4" />
            <span>Bulk Upload Topics</span>
          </Button>
        </div>
      </div>

      <div className="mb-6 flex flex-col md:flex-row gap-4">
        <div className="flex-1 relative">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
          <Input
            placeholder="Search topics by title or description..."
            className="pl-10"
            aria-label="Search topics"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
        {selectedTopics.size > 0 && (
          <Button
            variant="destructive"
            onClick={handleDeleteSelected}
            disabled={deleteMutation.isPending}
          >
            <Trash2 className="mr-2 h-4 w-4" />
            Delete Selected ({selectedTopics.size})
          </Button>
        )}
      </div>

      <Card>
        <Tabs defaultValue="pending">
          <CardHeader className="pb-0">
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="pending">
                Pending
                {pendingTopics && <span className="ml-2 text-xs px-2 py-1 bg-accent/20 text-accent-foreground rounded-full">{filteredPending.length}</span>}
              </TabsTrigger>
              <TabsTrigger value="approved">
                Approved
                {approvedTopics && <span className="ml-2 text-xs px-2 py-1 bg-secondary/20 text-secondary rounded-full">{filteredApproved.length}</span>}
              </TabsTrigger>
              <TabsTrigger value="rejected">
                Rejected
                {rejectedTopics && <span className="ml-2 text-xs px-2 py-1 bg-destructive/20 text-destructive rounded-full">{filteredRejected.length}</span>}
              </TabsTrigger>
            </TabsList>
          </CardHeader>

          <CardContent className="pt-6">
            <TabsContent value="pending">
              {isLoading ? (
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
                        <TableHead className="w-[50px]">
                          <Checkbox
                            checked={filteredPending.length > 0 && selectedTopics.size === filteredPending.length}
                            onCheckedChange={(checked) => {
                              if (checked) {
                                setSelectedTopics(new Set(filteredPending.map(t => t.id)));
                              } else {
                                setSelectedTopics(new Set());
                              }
                            }}
                          />
                        </TableHead>
                        <TableHead>Topic</TableHead>
                        <TableHead>Course</TableHead>
                        <TableHead>Submitted By</TableHead>
                        <TableHead>Date</TableHead>
                        <TableHead className="text-right">Action</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredPending.length > 0 ? (
                        filteredPending.map((topic) => (
                          <TableRow key={topic.id} className="hover:bg-muted/50">
                            <TableCell>
                              <Checkbox
                                checked={selectedTopics.has(topic.id)}
                                onCheckedChange={(checked) => handleTopicSelect(topic.id, checked as boolean)}
                              />
                            </TableCell>
                            <TableCell>
                              <div>
                                <div className="flex items-center gap-2 flex-wrap mb-0.5">
                                  {topic.topicCode && (
                                    <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-mono font-bold bg-purple-100 text-purple-700 dark:bg-purple-900/50 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                                      {topic.topicCode}
                                    </span>
                                  )}
                                  <p className="font-medium text-foreground">{topic.title}</p>
                                </div>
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
                                <div className="w-8 h-8 rounded-full bg-secondary/10 flex items-center justify-center">
                                  <span className="text-secondary font-medium text-sm">
                                    {topic.submittedBy?.firstName?.charAt(0)}
                                    {topic.submittedBy?.lastName?.charAt(0)}
                                  </span>
                                </div>
                                <div>
                                  <p>{topic.submittedBy?.firstName} {topic.submittedBy?.lastName}</p>
                                  {/* <p className="text-xs text-muted-foreground">{topic.submittedBy?.department}</p> */}
                                </div>
                              </div>
                            </TableCell>
                            <TableCell className="text-muted-foreground">
                              {new Date(topic.createdAt).toLocaleDateString()}
                            </TableCell>
                            <TableCell className="text-right">
                              <div className="flex space-x-2 justify-end">
                                <Button
                                  variant="default"
                                  size="sm"
                                  className="bg-secondary hover:bg-secondary/90"
                                  onClick={() => openTopicModal(topic)}
                                >
                                  Review
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        ))
                      ) : (
                        <TableRow>
                          <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                            {searchQuery
                              ? "No pending topics match your filters"
                              : "No pending topics to approve"}
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              )}
            </TabsContent>

            <TabsContent value="approved">
              {isLoadingApproved ? (
                <Skeleton className="h-64 w-full" />
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-[50px]">
                          <Checkbox
                            checked={filteredApproved.length > 0 && selectedTopics.size === filteredApproved.length}
                            onCheckedChange={(checked) => {
                              if (checked) {
                                setSelectedTopics(new Set(filteredApproved.map(t => t.id)));
                              } else {
                                setSelectedTopics(new Set());
                              }
                            }}
                          />
                        </TableHead>
                        <TableHead>Topic</TableHead>
                        <TableHead>Course</TableHead>
                        <TableHead>Submitted By</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Date Approved</TableHead>
                        <TableHead className="text-right">Action</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredApproved.length > 0 ? (
                        filteredApproved.map((topic) => (
                          <TableRow key={topic.id} className="hover:bg-muted/50">
                            <TableCell>
                              <Checkbox
                                checked={selectedTopics.has(topic.id)}
                                onCheckedChange={(checked) => handleTopicSelect(topic.id, checked as boolean)}
                              />
                            </TableCell>
                            <TableCell>
                              <div>
                                <div className="flex items-center gap-2 flex-wrap mb-0.5">
                                  {topic.topicCode && (
                                    <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-mono font-bold bg-purple-100 text-purple-700 dark:bg-purple-900/50 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                                      {topic.topicCode}
                                    </span>
                                  )}
                                  <p className="font-medium text-foreground">{topic.title}</p>
                                </div>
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
                                <div className="w-8 h-8 rounded-full bg-secondary/10 flex items-center justify-center">
                                  <span className="text-secondary font-medium text-sm">
                                    {topic.submittedBy?.firstName?.charAt(0)}
                                    {topic.submittedBy?.lastName?.charAt(0)}
                                  </span>
                                </div>
                                <div>
                                  <p>{topic.submittedBy?.firstName} {topic.submittedBy?.lastName}</p>
                                  {/* <p className="text-xs text-muted-foreground">{topic.submittedBy?.department}</p> */}
                                </div>
                              </div>
                            </TableCell>
                            <TableCell>
                              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-secondary/10 text-secondary">
                                <CheckCircle className="mr-1 h-3 w-3" /> Approved
                              </span>
                            </TableCell>
                            <TableCell className="text-muted-foreground">
                              {new Date(topic.updatedAt || topic.createdAt).toLocaleDateString()}
                            </TableCell>
                            <TableCell className="text-right">
                              <Button
                                variant="ghost"
                                size="sm"
                                className="text-destructive hover:text-destructive hover:bg-destructive/10"
                                onClick={() => {
                                  if (window.confirm("Are you sure you want to delete this topic?")) {
                                    deleteMutation.mutate([topic.id]);
                                  }
                                }}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))
                      ) : (
                        <TableRow>
                          <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                            {searchQuery
                              ? "No approved topics match your filters"
                              : "No approved topics yet"}
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              )}
            </TabsContent>

            <TabsContent value="rejected">
              {isLoadingRejected ? (
                <Skeleton className="h-64 w-full" />
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-[50px]">
                          <Checkbox
                            checked={filteredRejected.length > 0 && selectedTopics.size === filteredRejected.length}
                            onCheckedChange={(checked) => {
                              if (checked) {
                                setSelectedTopics(new Set(filteredRejected.map(t => t.id)));
                              } else {
                                setSelectedTopics(new Set());
                              }
                            }}
                          />
                        </TableHead>
                        <TableHead>Topic</TableHead>
                        <TableHead>Course</TableHead>
                        <TableHead>Submitted By</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Feedback</TableHead>
                        <TableHead className="text-right">Action</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredRejected.length > 0 ? (
                        filteredRejected.map((topic) => (
                          <TableRow key={topic.id} className="hover:bg-muted/50">
                            <TableCell>
                              <Checkbox
                                checked={selectedTopics.has(topic.id)}
                                onCheckedChange={(checked) => handleTopicSelect(topic.id, checked as boolean)}
                              />
                            </TableCell>
                            <TableCell>
                              <div>
                                <div className="flex items-center gap-2 flex-wrap mb-0.5">
                                  {topic.topicCode && (
                                    <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-mono font-bold bg-purple-100 text-purple-700 dark:bg-purple-900/50 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                                      {topic.topicCode}
                                    </span>
                                  )}
                                  <p className="font-medium text-foreground">{topic.title}</p>
                                </div>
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
                                <div className="w-8 h-8 rounded-full bg-secondary/10 flex items-center justify-center">
                                  <span className="text-secondary font-medium text-sm">
                                    {topic.submittedBy?.firstName?.charAt(0)}
                                    {topic.submittedBy?.lastName?.charAt(0)}
                                  </span>
                                </div>
                                <div>
                                  <p>{topic.submittedBy?.firstName} {topic.submittedBy?.lastName}</p>
                                  {/* <p className="text-xs text-muted-foreground">{topic.submittedBy?.department}</p> */}
                                </div>
                              </div>
                            </TableCell>
                            <TableCell>
                              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-destructive/10 text-destructive">
                                <XCircle className="mr-1 h-3 w-3" /> Rejected
                              </span>
                            </TableCell>
                            <TableCell className="text-muted-foreground">
                              {topic.feedback || "No feedback provided"}
                            </TableCell>
                            <TableCell className="text-right">
                              <Button
                                variant="ghost"
                                size="sm"
                                className="text-destructive hover:text-destructive hover:bg-destructive/10"
                                onClick={() => {
                                  if (window.confirm("Are you sure you want to delete this topic?")) {
                                    deleteMutation.mutate([topic.id]);
                                  }
                                }}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))
                      ) : (
                        <TableRow>
                          <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                            {searchQuery
                              ? "No rejected topics match your filters"
                              : "No rejected topics"}
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              )}
            </TabsContent>
          </CardContent>
        </Tabs>
      </Card>

      {/* Review Topic Modal */}
      <Modal
        isOpen={isTopicModalOpen}
        onClose={closeTopicModal}
        title="Review Project Topic"
      >
        {selectedTopic && (
          <>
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
                <p className="text-sm text-muted-foreground">Technology</p>
                <p className="font-medium">{selectedTopic.technology}</p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Date Submitted</p>
                <p className="font-medium">
                  {new Date(selectedTopic.createdAt).toLocaleDateString()}
                </p>
              </div>
            </div>

            <div className="mb-4">
              <Label htmlFor="feedback" className="block text-sm font-medium mb-1">Feedback (optional)</Label>
              <Textarea
                id="feedback"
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
                onClick={closeTopicModal}
              >
                Cancel
              </Button>
              <Button
                variant="destructive"
                onClick={handleReject}
                disabled={rejectMutation.isPending || approveMutation.isPending}
              >
                {rejectMutation.isPending ? "Rejecting..." : "Reject Topic"}
              </Button>
              <Button
                variant="default"
                className="bg-secondary hover:bg-secondary/90"
                onClick={handleApprove}
                disabled={rejectMutation.isPending || approveMutation.isPending}
              >
                {approveMutation.isPending ? "Approving..." : "Approve Topic"}
              </Button>
            </div>
          </>
        )}
      </Modal>

      <TopicBulkOnboardingModal
        isOpen={isBulkTopicModalOpen}
        onClose={() => setIsBulkTopicModalOpen(false)}
      />

      {/* Admin & Coordinator Direct Topic Creation Dialog */}
      <Dialog open={isAddTopicModalOpen} onOpenChange={setIsAddTopicModalOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl font-bold">
              <BookOpen className="h-5 w-5 text-primary" />
              <span>Add & Assign Project Topic</span>
            </DialogTitle>
            <DialogDescription>
              Create an approved project topic and directly assign it to a faculty supervisor.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateTopicSubmit} className="space-y-4 py-2">
            {/* Faculty Supervisor Selection */}
            <div className="space-y-1.5">
              <Label htmlFor="faculty-select" className="text-sm font-semibold flex items-center gap-1.5">
                <GraduationCap className="h-4 w-4 text-primary" />
                Assign Faculty / Supervisor <span className="text-destructive">*</span>
              </Label>
              <Select value={newTopicFacultyId} onValueChange={setNewTopicFacultyId}>
                <SelectTrigger id="faculty-select" className="w-full">
                  <SelectValue placeholder="Select faculty supervisor..." />
                </SelectTrigger>
                <SelectContent className="max-h-60">
                  {supervisors.map((s) => (
                    <SelectItem key={s.id} value={String(s.id)}>
                      {s.prefix ? `${s.prefix} ` : ""}{s.firstName} {s.lastName}
                      {s.department ? ` — ${s.department}` : ""}
                      {s.empId ? ` (${s.empId})` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Topic Title */}
            <div className="space-y-1.5">
              <Label htmlFor="topic-title" className="text-sm font-semibold">
                Topic Title <span className="text-destructive">*</span>
              </Label>
              <Input
                id="topic-title"
                placeholder="e.g. AI-Powered Smart Campus Navigation System"
                value={newTopicTitle}
                onChange={(e) => setNewTopicTitle(e.target.value)}
                required
              />
            </div>

            {/* Course & Project Type Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="topic-course" className="text-sm font-semibold">
                  Course / Program <span className="text-destructive">*</span>
                </Label>
                <Select value={newTopicCourse} onValueChange={setNewTopicCourse}>
                  <SelectTrigger id="topic-course">
                    <SelectValue placeholder="Select course" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="BCA">BCA</SelectItem>
                    <SelectItem value="MCA">MCA</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="topic-type" className="text-sm font-semibold">
                  Project Domain / Type <span className="text-destructive">*</span>
                </Label>
                <Select value={newTopicType} onValueChange={setNewTopicType}>
                  <SelectTrigger id="topic-type">
                    <SelectValue placeholder="Select domain" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Web Application">Web Application</SelectItem>
                    <SelectItem value="Mobile Application">Mobile Application</SelectItem>
                    <SelectItem value="AI / Machine Learning">AI / Machine Learning</SelectItem>
                    <SelectItem value="Cloud & DevOps">Cloud & DevOps</SelectItem>
                    <SelectItem value="IoT & Embedded Systems">IoT & Embedded Systems</SelectItem>
                    <SelectItem value="Cybersecurity">Cybersecurity</SelectItem>
                    <SelectItem value="Data Science & Analytics">Data Science & Analytics</SelectItem>
                    <SelectItem value="Desktop Application">Desktop Application</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Technology Stack & Estimated Complexity Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="topic-tech" className="text-sm font-semibold">
                  Required Technologies <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="topic-tech"
                  placeholder="e.g. React, Node.js, PostgreSQL, Tailwind"
                  value={newTopicTech}
                  onChange={(e) => setNewTopicTech(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="topic-complexity" className="text-sm font-semibold">
                  Complexity Level
                </Label>
                <Select value={newTopicComplexity} onValueChange={setNewTopicComplexity}>
                  <SelectTrigger id="topic-complexity">
                    <SelectValue placeholder="Select complexity" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Easy">Easy</SelectItem>
                    <SelectItem value="Medium">Medium</SelectItem>
                    <SelectItem value="Hard">Hard</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Description */}
            <div className="space-y-1.5">
              <Label htmlFor="topic-desc" className="text-sm font-semibold">
                Topic Description
              </Label>
              <Textarea
                id="topic-desc"
                placeholder="Provide a comprehensive summary of the project scope, objectives, and deliverables..."
                rows={4}
                value={newTopicDescription}
                onChange={(e) => setNewTopicDescription(e.target.value)}
              />
            </div>

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsAddTopicModalOpen(false)}
                disabled={createDirectTopicMutation.isPending}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                className="bg-primary hover:bg-primary/90 text-primary-foreground gap-1.5"
                disabled={createDirectTopicMutation.isPending}
              >
                {createDirectTopicMutation.isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Creating & Approving...</span>
                  </>
                ) : (
                  <>
                    <Plus className="h-4 w-4" />
                    <span>Create & Approve Topic</span>
                  </>
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </MainLayout>
  );
}
