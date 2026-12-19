import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { getQueryFn, apiRequest } from "@/lib/queryClient";
import MainLayout from "@/components/layout/main-layout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SearchBar } from "@/components/ui/search-bar";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Bell, CheckCheck, Search, Trash2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import type { Notification } from "@shared/schema";
import { filterBySearchQuery, createSearchDocument } from "@/lib/search-index";

export default function Notifications() {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [searchQuery, setSearchQuery] = useState("");

  const { data: notifications, isLoading } = useQuery<Notification[]>({
    queryKey: ["/api/notifications"],
    queryFn: getQueryFn({ on401: "returnNull" }),
    enabled: !!user,
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["/api/notifications"] });

  const markAsReadMutation = useMutation({
    mutationFn: async (id: number) => {
      await apiRequest("PATCH", `/api/notifications/${id}/read`);
    },
    onSuccess: invalidate,
  });

  const markAllAsReadMutation = useMutation({
    mutationFn: async () => {
      await apiRequest("POST", "/api/notifications/read-all");
    },
    onSuccess: () => {
      invalidate();
      toast({
        title: "Notifications marked as read",
        description: "All notifications have been marked as read.",
      });
    },
  });

  const clearAllMutation = useMutation({
    mutationFn: async () => {
      await apiRequest("DELETE", "/api/notifications");
    },
    onSuccess: () => {
      invalidate();
      toast({
        title: "Notifications cleared",
        description: "All notifications have been cleared.",
      });
    },
  });

  const formatDate = (date: string | Date) => {
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      hour12: true
    }).format(new Date(date));
  };

  const list = notifications ?? [];
  const statusFiltered = list.filter(notification => {
    if (filter === 'unread') return !notification.isRead;
    return true;
  });

  const filteredNotifications = filterBySearchQuery(statusFiltered, searchQuery, notification =>
    createSearchDocument(
      notification.title,
      notification.message
    )
  );

  const unreadCount = list.filter(n => !n.isRead).length;

  if (!user) {
    return (
      <MainLayout>
        <div className="flex items-center justify-center h-full">
          <Card className="w-full max-w-md">
            <CardHeader>
              <CardTitle>Not Authenticated</CardTitle>
              <CardDescription>
                You need to be logged in to view notifications.
              </CardDescription>
            </CardHeader>
          </Card>
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <div className="mb-6">
        <h1 className="text-2xl font-medium tracking-[-0.01em] text-foreground mb-1">Notifications</h1>
        <p className="text-muted-foreground">View and manage your notifications</p>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>All Notifications</CardTitle>
              <CardDescription>
                {isLoading ? "Loading notifications..." : `You have ${unreadCount} unread notification${unreadCount === 1 ? "" : "s"}`}
              </CardDescription>
            </div>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => markAllAsReadMutation.mutate()}
                disabled={unreadCount === 0 || markAllAsReadMutation.isPending}
              >
                <CheckCheck className="w-4 h-4 mr-2" />
                Mark all read
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => clearAllMutation.mutate()}
                disabled={list.length === 0 || clearAllMutation.isPending}
              >
                <Trash2 className="w-4 h-4 mr-2" />
                Clear all
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 mb-6">
            <SearchBar
              containerClassName="flex-1"
              placeholder="Search notifications..."
              aria-label="Search notifications"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onClear={() => setSearchQuery("")}
            />
            <Select value={filter} onValueChange={(value: 'all' | 'unread') => setFilter(value)}>
              <SelectTrigger className="w-full sm:w-44 h-12 rounded-full border-0 ring-1 ring-inset ring-md-outline-variant/60 bg-md-surface-container-low px-4 text-sm font-medium text-md-on-surface shadow-sm hover:bg-md-surface-container-high focus:ring-2 focus:ring-md-primary">
                <SelectValue placeholder="Filter notifications" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All</SelectItem>
                <SelectItem value="unread">Unread</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1">
            {filteredNotifications.map((notification) => (
              <div
                key={notification.id}
                className={`flex items-start gap-4 p-4 rounded-2xl transition-colors cursor-pointer hover:bg-accent/50 ${
                  notification.isRead ? 'opacity-70 bg-background' : 'bg-accent'
                }`}
                onClick={() => {
                  if (!notification.isRead) markAsReadMutation.mutate(notification.id);
                }}
              >
                <div className="mt-1">
                  <Bell className="w-4 h-4 text-primary" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-medium text-sm">{notification.title}</p>
                      <p className="text-sm text-muted-foreground">{notification.message}</p>
                    </div>
                    <span className="text-xs text-muted-foreground whitespace-nowrap">
                      {formatDate(notification.createdAt)}
                    </span>
                  </div>
                </div>
              </div>
            ))}

            {filteredNotifications.length === 0 && (
              <div className="text-center py-8 text-muted-foreground">
                {isLoading ? "Loading..." : "No notifications found"}
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </MainLayout>
  );
}
