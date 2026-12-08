import { useState, useEffect } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useMutation, useQuery } from "@tanstack/react-query";
import MainLayout from "@/components/layout/main-layout";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Separator } from "@/components/ui/separator";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useTheme } from "@/components/theme-provider";
import { Moon, Sun, Monitor, Github, ExternalLink, GitBranch, Mail } from "lucide-react";
import { extractGithubUsername, githubProfileSchema, type GithubProfileFormValues } from "@shared/schema";
import { GitHubBadge } from "@/components/github-badge";

const profileFormSchema = z.object({
  prefix: z.string().optional(),
  firstName: z.string().min(1, "First name is required"),
  lastName: z.string().min(1, "Last name is required"),
  email: z.string().email("Invalid email address"),
  mobile: z.string().optional(),
});

const passwordFormSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required"),
  newPassword: z.string().min(6, "Password must be at least 6 characters"),
  confirmPassword: z.string().min(1, "Please confirm your password"),
}).refine((data) => data.newPassword === data.confirmPassword, {
  message: "Passwords don't match",
  path: ["confirmPassword"],
});

type ProfileFormValues = z.infer<typeof profileFormSchema>;
type PasswordFormValues = z.infer<typeof passwordFormSchema>;

export default function Settings() {
  const { user } = useAuth();
  const { toast } = useToast();
  const { theme, setTheme } = useTheme();
  const [notificationSettings, setNotificationSettings] = useState({
    emailNotifications: true,
    projectUpdates: true,
    deadlineReminders: true,
    systemAnnouncements: true,
  });

  const { data: userPreferences } = useQuery<{
    emailNotifications: boolean;
    projectUpdates: boolean;
    deadlineReminders: boolean;
    systemAnnouncements: boolean;
  }>({
    queryKey: ["/api/user/notifications"],
    queryFn: async () => {
      const res = await apiRequest("GET", "/api/user/notifications");
      return await res.json();
    },
    enabled: !!user,
  });

  useEffect(() => {
    if (userPreferences) {
      setNotificationSettings({
        emailNotifications: userPreferences.emailNotifications !== false,
        projectUpdates: userPreferences.projectUpdates !== false,
        deadlineReminders: userPreferences.deadlineReminders !== false,
        systemAnnouncements: userPreferences.systemAnnouncements !== false,
      });
    }
  }, [userPreferences]);

  const profileForm = useForm<ProfileFormValues>({
    resolver: zodResolver(profileFormSchema),
    defaultValues: {
      prefix: (user as any)?.prefix || "",
      firstName: user?.firstName || "",
      lastName: user?.lastName || "",
      email: user?.email || "",
      mobile: (user as any)?.mobile || "",
    },
  });

  useEffect(() => {
    if (user) {
      profileForm.reset({
        prefix: (user as any)?.prefix || "",
        firstName: user.firstName || "",
        lastName: user.lastName || "",
        email: user.email || "",
        mobile: (user as any)?.mobile || "",
      });
    }
  }, [user, profileForm]);

  const passwordForm = useForm<PasswordFormValues>({
    resolver: zodResolver(passwordFormSchema),
    defaultValues: {
      currentPassword: "",
      newPassword: "",
      confirmPassword: "",
    },
  });

  const githubForm = useForm<GithubProfileFormValues>({
    resolver: zodResolver(githubProfileSchema),
    defaultValues: {
      githubUsername: (user as any)?.githubUsername || "",
      githubProfileUrl: (user as any)?.githubProfileUrl || "",
      githubRepoUrl: (user as any)?.githubRepoUrl || "",
      githubEmail: (user as any)?.githubEmail || "",
    },
  });

  useEffect(() => {
    if (user) {
      githubForm.reset({
        githubUsername: (user as any)?.githubUsername || "",
        githubProfileUrl: (user as any)?.githubProfileUrl || "",
        githubRepoUrl: (user as any)?.githubRepoUrl || "",
        githubEmail: (user as any)?.githubEmail || "",
      });
    }
  }, [user, githubForm]);

  const updateProfileMutation = useMutation({
    mutationFn: async (data: ProfileFormValues) => {
      const res = await apiRequest("PATCH", "/api/user/profile", data);
      return await res.json();
    },
    onSuccess: (updatedUser) => {
      toast({
        title: "Profile updated",
        description: "Your profile information has been updated successfully.",
      });
      queryClient.setQueryData(["/api/user"], updatedUser);
    },
    onError: (error: Error) => {
      toast({
        title: "Update failed",
        description: error.message,
        variant: "destructive",
      });
    }
  });

  const updatePasswordMutation = useMutation({
    mutationFn: async (data: PasswordFormValues) => {
      const res = await apiRequest("POST", "/api/user/change-password", data);
      return await res.json();
    },
    onSuccess: () => {
      toast({
        title: "Password updated",
        description: "Your password has been changed successfully.",
      });
      passwordForm.reset();
    },
    onError: (error: Error) => {
      toast({
        title: "Password change failed",
        description: error.message,
        variant: "destructive",
      });
    }
  });

  const updateGithubMutation = useMutation({
    mutationFn: async (data: GithubProfileFormValues) => {
      const res = await apiRequest("PATCH", "/api/user/github-profile", data);
      return await res.json();
    },
    onSuccess: (updatedUser) => {
      toast({
        title: "GitHub profile updated",
        description: `Linked @${updatedUser.githubUsername} successfully.`,
      });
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
    },
    onError: (error: Error) => {
      toast({
        title: "GitHub update failed",
        description: error.message,
        variant: "destructive",
      });
    }
  });

  const updateNotificationsMutation = useMutation({
    mutationFn: async (data: typeof notificationSettings) => {
      const res = await apiRequest("PATCH", "/api/user/notifications", data);
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/user/notifications"] });
      toast({
        title: "Notification settings updated",
        description: "Your notification preferences have been saved.",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Update failed",
        description: error.message,
        variant: "destructive",
      });
    }
  });

  const onProfileSubmit = (data: ProfileFormValues) => {
    updateProfileMutation.mutate(data);
  };

  const onPasswordSubmit = (data: PasswordFormValues) => {
    updatePasswordMutation.mutate(data);
  };

  const onGithubSubmit = (data: GithubProfileFormValues) => {
    const clean = extractGithubUsername(data.githubUsername);
    updateGithubMutation.mutate({
      ...data,
      githubUsername: clean,
      githubProfileUrl: (data.githubProfileUrl || "").trim() || `https://github.com/${clean}`,
    });
  };

  const handleNotificationChange = (key: keyof typeof notificationSettings) => {
    setNotificationSettings(prev => {
      const updated = { ...prev, [key]: !prev[key] };
      updateNotificationsMutation.mutate(updated);
      return updated;
    });
  };

  if (!user) {
    return (
      <MainLayout>
        <div className="flex items-center justify-center h-full">
          <Card className="w-full max-w-md">
            <CardHeader>
              <CardTitle>Not Authenticated</CardTitle>
              <CardDescription>
                You need to be logged in to access this page.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-center text-muted-foreground">
                Please log in to view your settings.
              </p>
            </CardContent>
          </Card>
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-foreground mb-1">Settings</h1>
        <p className="text-muted-foreground">Manage your account settings and preferences</p>
      </div>

      <Tabs defaultValue="profile" className="space-y-6">
        <TabsList>
          <TabsTrigger value="profile">Profile</TabsTrigger>
          <TabsTrigger value="github" className="gap-1.5">
            <Github className="w-3.5 h-3.5" />
            GitHub Profile
          </TabsTrigger>
          <TabsTrigger value="password">Password</TabsTrigger>
          <TabsTrigger value="notifications">Notifications</TabsTrigger>
          <TabsTrigger value="appearance">Appearance</TabsTrigger>
        </TabsList>

        <TabsContent value="profile">
          <Card>
            <CardHeader>
              <CardTitle>Profile Information</CardTitle>
              <CardDescription>
                Update your personal information and email address
              </CardDescription>
            </CardHeader>
            <CardContent>
              {/* User Identity & Designation Banner */}
              <div className="flex items-center gap-4 p-4 mb-6 rounded-xl border bg-muted/30">
                <div className="w-14 h-14 rounded-full bg-purple-500/10 text-purple-600 dark:bg-purple-500/20 dark:text-purple-400 flex items-center justify-center font-bold text-xl border border-purple-200 dark:border-purple-800 shrink-0">
                  {user.firstName ? user.firstName.charAt(0) : "U"}{user.lastName ? user.lastName.charAt(0) : ""}
                </div>
                <div className="space-y-1">
                  <h3 className="text-lg font-bold text-foreground leading-none">
                    {(user as any).prefix ? `${(user as any).prefix} ` : ""}{user.firstName} {user.lastName}
                  </h3>
                  {/* Visually displaying designation directly below user's name */}
                  <div className="flex items-center gap-2 flex-wrap pt-0.5">
                    {(user as any).designation ? (
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 border border-blue-200 dark:border-blue-800/40">
                        {(user as any).designation}
                      </span>
                    ) : (
                      <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-muted text-muted-foreground capitalize">
                        {user.role}
                      </span>
                    )}

                    {(user as any).empId && (
                      <span className="text-xs text-muted-foreground font-mono bg-background px-2 py-0.5 rounded border">
                        Emp. ID: {(user as any).empId}
                      </span>
                    )}

                    {(user as any).department && (
                      <span className="text-xs text-muted-foreground">
                        • {(user as any).department}
                      </span>
                    )}

                    <GitHubBadge
                      githubUsername={(user as any).githubUsername}
                      githubProfileUrl={(user as any).githubProfileUrl}
                      githubRepoUrl={(user as any).githubRepoUrl}
                      showRepo
                    />
                  </div>
                </div>
              </div>

              <Form {...profileForm}>
                <form onSubmit={profileForm.handleSubmit(onProfileSubmit)} className="space-y-6">
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                    <div className="md:col-span-1 space-y-2">
                      <FormField
                        control={profileForm.control}
                        name="prefix"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Prefix</FormLabel>
                            <FormControl>
                              <Input placeholder="e.g. Dr. / Mr. / Ms." {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>
                    <div className="md:col-span-1 space-y-2">
                      <FormField
                        control={profileForm.control}
                        name="firstName"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>First Name</FormLabel>
                            <FormControl>
                              <Input {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>
                    <div className="md:col-span-2 space-y-2">
                      <FormField
                        control={profileForm.control}
                        name="lastName"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Last Name</FormLabel>
                            <FormControl>
                              <Input {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <FormField
                        control={profileForm.control}
                        name="email"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Official Email</FormLabel>
                            <FormControl>
                              <Input type="email" {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>
                    <div className="space-y-2">
                      <FormField
                        control={profileForm.control}
                        name="mobile"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Mobile Number</FormLabel>
                            <FormControl>
                              <Input placeholder="e.g. 9984171083" {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>
                  </div>

                  {/* Designation field: Disabled for supervisors, managed by admins */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label>Academic Designation</Label>
                      <span className="text-[11px] text-muted-foreground">Managed by Administrators</span>
                    </div>
                    <Input
                      value={(user as any).designation || (user.role === "supervisor" ? "Supervisor" : user.role)}
                      disabled
                      className="bg-muted/50 cursor-not-allowed text-foreground"
                    />
                    <p className="text-xs text-muted-foreground">
                      Your designation is officially assigned by the department and can only be modified by administrators.
                    </p>
                  </div>

                  {(user as any).department && (
                    <div className="space-y-2">
                      <Label>Department</Label>
                      <Input value={(user as any).department} disabled className="bg-muted/50 cursor-not-allowed text-foreground" />
                    </div>
                  )}

                  <div className="space-y-2">
                    <Label>Username</Label>
                    <Input value={user.username} disabled className="bg-muted/50 cursor-not-allowed font-mono" />
                    <p className="text-xs text-muted-foreground">
                      Your username cannot be changed.
                    </p>
                  </div>

                  <div className="space-y-2">
                    <Label>System Role</Label>
                    <Input value={user.role} disabled className="bg-muted/50 cursor-not-allowed capitalize" />
                  </div>

                  <div className="flex justify-end">
                    <Button
                      type="submit"
                      disabled={updateProfileMutation.isPending}
                    >
                      {updateProfileMutation.isPending ? "Saving..." : "Save Changes"}
                    </Button>
                  </div>
                </form>
              </Form>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="github">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-4 flex-wrap">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-lg bg-zinc-900 dark:bg-zinc-800 text-white flex items-center justify-center border border-border">
                    <Github className="w-5 h-5" />
                  </div>
                  <div>
                    <CardTitle>GitHub Account Information</CardTitle>
                    <CardDescription>
                      Manage your departmental GitHub profile and project repository link
                    </CardDescription>
                  </div>
                </div>
                <GitHubBadge
                  githubUsername={(user as any).githubUsername}
                  githubProfileUrl={(user as any).githubProfileUrl}
                  githubRepoUrl={(user as any).githubRepoUrl}
                  showRepo
                  showMissing
                />
              </div>
            </CardHeader>
            <CardContent>
              <Form {...githubForm}>
                <form onSubmit={githubForm.handleSubmit(onGithubSubmit)} className="space-y-6">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <FormField
                      control={githubForm.control}
                      name="githubUsername"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>GitHub Username</FormLabel>
                          <FormControl>
                            <Input
                              placeholder="e.g. octocat"
                              className="font-mono"
                              {...field}
                              onChange={(e) => {
                                const val = e.target.value;
                                field.onChange(val);
                                const clean = extractGithubUsername(val);
                                githubForm.setValue(
                                  "githubProfileUrl",
                                  clean ? `https://github.com/${clean}` : "",
                                  { shouldDirty: true }
                                );
                              }}
                            />
                          </FormControl>
                          <FormDescription>
                            Your public GitHub handle (e.g. <span className="font-mono">@octocat</span>).
                          </FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={githubForm.control}
                      name="githubProfileUrl"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>GitHub Profile URL</FormLabel>
                          <div className="flex items-center gap-2">
                            <FormControl>
                              <Input
                                placeholder="https://github.com/username"
                                className="font-mono text-sm"
                                {...field}
                                value={field.value || ""}
                              />
                            </FormControl>
                            {field.value && /^https?:\/\/(www\.)?github\.com\/.+/i.test(field.value) && (
                              <a
                                href={field.value}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center justify-center h-9 w-9 rounded-md border border-border bg-muted/40 hover:bg-muted shrink-0"
                                title="Open GitHub profile"
                              >
                                <ExternalLink className="w-4 h-4" />
                              </a>
                            )}
                          </div>
                          <FormDescription>
                            Direct profile URL displayed to faculty &amp; coordinators.
                          </FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <FormField
                      control={githubForm.control}
                      name="githubRepoUrl"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="flex items-center gap-1.5">
                            <GitBranch className="w-3.5 h-3.5 text-muted-foreground" />
                            Project Repository URL <span className="text-xs text-muted-foreground font-normal">(Optional)</span>
                          </FormLabel>
                          <FormControl>
                            <Input
                              placeholder="https://github.com/username/project-repo"
                              className="font-mono text-sm"
                              {...field}
                              value={field.value || ""}
                            />
                          </FormControl>
                          <FormDescription>
                            Link your primary project repository if created.
                          </FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={githubForm.control}
                      name="githubEmail"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="flex items-center gap-1.5">
                            <Mail className="w-3.5 h-3.5 text-muted-foreground" />
                            Git Commit Email <span className="text-xs text-muted-foreground font-normal">(Optional)</span>
                          </FormLabel>
                          <FormControl>
                            <Input
                              type="email"
                              placeholder="you@example.com"
                              {...field}
                              value={field.value || ""}
                            />
                          </FormControl>
                          <FormDescription>
                            Email associated with your Git commits.
                          </FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>

                  <div className="flex justify-end">
                    <Button type="submit" disabled={updateGithubMutation.isPending} className="gap-2">
                      <Github className="w-4 h-4" />
                      {updateGithubMutation.isPending ? "Saving..." : "Save GitHub Profile"}
                    </Button>
                  </div>
                </form>
              </Form>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="password">
          <Card>
            <CardHeader>
              <CardTitle>Change Password</CardTitle>
              <CardDescription>
                Update your password to keep your account secure
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Form {...passwordForm}>
                <form onSubmit={passwordForm.handleSubmit(onPasswordSubmit)} className="space-y-6">
                  <div className="space-y-2">
                    <FormField
                      control={passwordForm.control}
                      name="currentPassword"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Current Password</FormLabel>
                          <FormControl>
                            <Input type="password" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>

                  <div className="space-y-2">
                    <FormField
                      control={passwordForm.control}
                      name="newPassword"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>New Password</FormLabel>
                          <FormControl>
                            <Input type="password" {...field} />
                          </FormControl>
                          <FormDescription>
                            Password must be at least 6 characters long.
                          </FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>

                  <div className="space-y-2">
                    <FormField
                      control={passwordForm.control}
                      name="confirmPassword"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Confirm New Password</FormLabel>
                          <FormControl>
                            <Input type="password" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>

                  <div className="flex justify-end">
                    <Button
                      type="submit"
                      disabled={updatePasswordMutation.isPending}
                    >
                      {updatePasswordMutation.isPending ? "Updating..." : "Update Password"}
                    </Button>
                  </div>
                </form>
              </Form>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="notifications">
          <Card>
            <CardHeader>
              <CardTitle>Notification Preferences</CardTitle>
              <CardDescription>
                Manage how you receive notifications and updates
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <Label htmlFor="email-notifications">Email Notifications</Label>
                    <p className="text-sm text-muted-foreground">
                      Receive email notifications for important updates
                    </p>
                  </div>
                  <Switch
                    id="email-notifications"
                    checked={notificationSettings.emailNotifications}
                    onCheckedChange={() => handleNotificationChange('emailNotifications')}
                  />
                </div>

                <Separator />

                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <Label htmlFor="project-updates">Project Updates</Label>
                    <p className="text-sm text-muted-foreground">
                      Notifications about changes to projects you're involved with
                    </p>
                  </div>
                  <Switch
                    id="project-updates"
                    checked={notificationSettings.projectUpdates}
                    onCheckedChange={() => handleNotificationChange('projectUpdates')}
                  />
                </div>

                <Separator />

                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <Label htmlFor="deadline-reminders">Deadline Reminders</Label>
                    <p className="text-sm text-muted-foreground">
                      Receive reminders about upcoming project deadlines
                    </p>
                  </div>
                  <Switch
                    id="deadline-reminders"
                    checked={notificationSettings.deadlineReminders}
                    onCheckedChange={() => handleNotificationChange('deadlineReminders')}
                  />
                </div>

                <Separator />

                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <Label htmlFor="system-announcements">System Announcements</Label>
                    <p className="text-sm text-muted-foreground">
                      Important announcements about the portal and university events
                    </p>
                  </div>
                  <Switch
                    id="system-announcements"
                    checked={notificationSettings.systemAnnouncements}
                    onCheckedChange={() => handleNotificationChange('systemAnnouncements')}
                  />
                </div>
              </div>
            </CardContent>
            <CardFooter className="flex justify-end">
              <p className="text-sm text-muted-foreground">
                Notification settings are saved automatically
              </p>
            </CardFooter>
          </Card>
        </TabsContent>

        <TabsContent value="appearance">
          <Card>
            <CardHeader>
              <CardTitle>Appearance</CardTitle>
              <CardDescription>
                Customize the appearance of the application
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="space-y-4">
                <h3 className="text-lg font-medium">Theme</h3>
                <p className="text-sm text-muted-foreground">
                  Select your preferred theme for the application.
                </p>
                <div className="grid grid-cols-3 gap-4">
                  <Button
                    variant={theme === "light" ? "default" : "outline"}
                    className="w-full"
                    onClick={() => setTheme("light")}
                  >
                    <Sun className="h-5 w-5 mr-2" />
                    Light
                  </Button>
                  <Button
                    variant={theme === "dark" ? "default" : "outline"}
                    className="w-full"
                    onClick={() => setTheme("dark")}
                  >
                    <Moon className="h-5 w-5 mr-2" />
                    Dark
                  </Button>
                  <Button
                    variant={theme === "system" ? "default" : "outline"}
                    className="w-full"
                    onClick={() => setTheme("system")}
                  >
                    <Monitor className="h-5 w-5 mr-2" />
                    System
                  </Button>
                </div>
                <p className="text-sm text-muted-foreground mt-3">
                  {theme === "system"
                    ? "Using your system theme preference"
                    : `Using ${theme} theme`}
                </p>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </MainLayout>
  );
}
