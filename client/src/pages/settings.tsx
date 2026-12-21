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
import { Badge } from "@/components/ui/badge";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useTheme } from "@/components/theme-provider";
import {
  Moon,
  Sun,
  Monitor,
  Github,
  ExternalLink,
  GitBranch,
  Mail,
  Settings as SettingsIcon,
  User as UserIcon,
  Lock,
  Bell,
  Palette,
  Save,
  Loader2,
  CheckCircle2,
  Eye,
  EyeOff,
} from "lucide-react";
import { extractGithubUsername, githubProfileSchema, type GithubProfileFormValues } from "@shared/schema";
import { GitHubBadge, getSafeGithubUrl } from "@/components/github-badge";

const profileFormSchema = z.object({
  prefix: z.string().optional(),
  firstName: z.string().min(1, "First name is required"),
  lastName: z.string().min(1, "Last name is required"),
  email: z.string().email("Invalid email address"),
  mobile: z.string().optional(),
});

const passwordFormSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required").max(128, "Password must be at most 128 characters"),
  newPassword: z.string().min(8, "Password must be at least 8 characters").max(128, "Password must be at most 128 characters"),
  confirmPassword: z.string().min(1, "Please confirm your password").max(128, "Password must be at most 128 characters"),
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
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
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
    },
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
    },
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
          return (
            typeof key === "string" &&
            (key.startsWith("/api/students") ||
              key.startsWith("/api/student-groups") ||
              key.startsWith("/api/projects"))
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
    },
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
    },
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
    setNotificationSettings((prev) => {
      const updated = { ...prev, [key]: !prev[key] };
      updateNotificationsMutation.mutate(updated);
      return updated;
    });
  };

  if (!user) {
    return (
      <MainLayout>
        <div className="flex items-center justify-center h-full py-12">
          <Card className="w-full max-w-md rounded-[28px]">
            <CardHeader>
              <CardTitle>Not Authenticated</CardTitle>
              <CardDescription>
                You need to be logged in to access this page.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-center text-sm text-md-on-surface-variant">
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
      {/* Page Header */}
      <div className="mb-8 flex items-start gap-4">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-md-primary-container text-md-on-primary-container shadow-sm">
          <SettingsIcon className="h-6 w-6" />
        </div>
        <div className="min-w-0">
          <h1 className="text-3xl font-medium tracking-[-0.01em] text-md-on-surface">
            Settings
          </h1>
          <p className="mt-1 text-sm md:text-base text-md-on-surface-variant leading-relaxed">
            Manage your account settings, linked GitHub profile, security, and preferences.
          </p>
        </div>
      </div>

      <Tabs defaultValue="profile" className="space-y-6">
        <div className="overflow-x-auto pb-1">
          <TabsList className="w-max min-w-full sm:min-w-0">
            <TabsTrigger value="profile" className="gap-2">
              <UserIcon className="h-4 w-4 shrink-0" />
              Profile
            </TabsTrigger>
            <TabsTrigger value="github" className="gap-2">
              <Github className="h-4 w-4 shrink-0" />
              GitHub Profile
            </TabsTrigger>
            <TabsTrigger value="password" className="gap-2">
              <Lock className="h-4 w-4 shrink-0" />
              Password
            </TabsTrigger>
            <TabsTrigger value="notifications" className="gap-2">
              <Bell className="h-4 w-4 shrink-0" />
              Notifications
            </TabsTrigger>
            <TabsTrigger value="appearance" className="gap-2">
              <Palette className="h-4 w-4 shrink-0" />
              Appearance
            </TabsTrigger>
          </TabsList>
        </div>

        {/* Profile Tab */}
        <TabsContent value="profile" className="mt-0">
          <Card>
            <CardHeader className="pb-4">
              <div className="flex items-start gap-4">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-md-primary-container text-md-on-primary-container">
                  <UserIcon className="h-6 w-6" />
                </div>
                <div className="min-w-0 space-y-1">
                  <CardTitle className="text-xl font-medium">Profile Information</CardTitle>
                  <CardDescription>
                    Update your personal information and official contact details
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* User Identity & Designation Banner */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-4 p-5 rounded-3xl bg-md-surface-container-low">
                <div className="w-14 h-14 rounded-full bg-md-primary-container text-md-on-primary-container flex items-center justify-center font-medium text-lg shrink-0">
                  {user.firstName ? user.firstName.charAt(0) : "U"}
                  {user.lastName ? user.lastName.charAt(0) : ""}
                </div>
                <div className="min-w-0 space-y-2">
                  <h3 className="text-lg font-medium text-md-on-surface leading-tight truncate">
                    {(user as any).prefix ? `${(user as any).prefix} ` : ""}
                    {user.firstName} {user.lastName}
                  </h3>
                  <div className="flex items-center gap-2 flex-wrap">
                    {(user as any).designation ? (
                      <Badge>{(user as any).designation}</Badge>
                    ) : (
                      <Badge variant="secondary" className="capitalize">
                        {user.role}
                      </Badge>
                    )}

                    {(user as any).empId && (
                      <span className="inline-flex items-center rounded-full bg-md-surface-container px-3 py-0.5 font-mono text-xs font-medium text-md-on-surface-variant">
                        Emp. ID: {(user as any).empId}
                      </span>
                    )}

                    {(user as any).department && (
                      <span className="text-xs text-md-on-surface-variant">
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
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-5">
                    <FormField
                      control={profileForm.control}
                      name="prefix"
                      render={({ field }) => (
                        <FormItem className="md:col-span-1">
                          <FormLabel>Prefix</FormLabel>
                          <FormControl>
                            <Input placeholder="e.g. Dr. / Mr. / Ms." {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={profileForm.control}
                      name="firstName"
                      render={({ field }) => (
                        <FormItem className="md:col-span-1">
                          <FormLabel>First Name</FormLabel>
                          <FormControl>
                            <Input {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={profileForm.control}
                      name="lastName"
                      render={({ field }) => (
                        <FormItem className="md:col-span-2">
                          <FormLabel>Last Name</FormLabel>
                          <FormControl>
                            <Input {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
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

                  <div className="rounded-3xl bg-md-surface-container-low p-5 space-y-5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <h4 className="text-sm font-medium text-md-on-surface">
                        Institutional &amp; Account Details
                      </h4>
                      <span className="text-xs text-md-on-surface-variant">
                        Managed by Administrators
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                      <div className="space-y-2">
                        <Label>Academic Designation</Label>
                        <Input
                          value={(user as any).designation || (user.role === "supervisor" ? "Supervisor" : user.role)}
                          disabled
                          className="bg-md-surface-container ring-md-outline-variant/50 text-md-on-surface-variant capitalize"
                        />
                        <p className="text-xs text-md-on-surface-variant">
                          Officially assigned by the department.
                        </p>
                      </div>

                      <div className="space-y-2">
                        <Label>Username</Label>
                        <Input
                          value={user.username}
                          disabled
                          className="bg-md-surface-container ring-md-outline-variant/50 text-md-on-surface-variant font-mono"
                        />
                        <p className="text-xs text-md-on-surface-variant">
                          Your username cannot be changed.
                        </p>
                      </div>

                      {(user as any).department && (
                        <div className="space-y-2">
                          <Label>Department</Label>
                          <Input
                            value={(user as any).department}
                            disabled
                            className="bg-md-surface-container ring-md-outline-variant/50 text-md-on-surface-variant"
                          />
                        </div>
                      )}

                      <div className="space-y-2">
                        <Label>System Role</Label>
                        <Input
                          value={user.role}
                          disabled
                          className="bg-md-surface-container ring-md-outline-variant/50 text-md-on-surface-variant capitalize"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex justify-end pt-2">
                    <Button
                      type="submit"
                      className="h-11 gap-2 min-w-[160px]"
                      disabled={updateProfileMutation.isPending}
                    >
                      {updateProfileMutation.isPending ? (
                        <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                      ) : (
                        <Save className="h-4 w-4 shrink-0" />
                      )}
                      {updateProfileMutation.isPending ? "Saving..." : "Save Changes"}
                    </Button>
                  </div>
                </form>
              </Form>
            </CardContent>
          </Card>
        </TabsContent>

        {/* GitHub Tab */}
        <TabsContent value="github" className="mt-0">
          <Card>
            <CardHeader className="pb-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-4">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-md-secondary-container text-md-on-secondary-container">
                    <Github className="h-6 w-6" />
                  </div>
                  <div className="min-w-0 space-y-1">
                    <CardTitle className="text-xl font-medium">GitHub Account Information</CardTitle>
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
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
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
                          <div className="flex items-center gap-2.5">
                            <FormControl>
                              <Input
                                placeholder="https://github.com/username"
                                className="font-mono text-sm"
                                {...field}
                                value={field.value || ""}
                              />
                            </FormControl>
                            {getSafeGithubUrl(field.value) && (
                              <a
                                href={getSafeGithubUrl(field.value) || undefined}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label="Open GitHub profile"
                                className="inline-flex items-center justify-center h-12 w-12 rounded-full bg-md-secondary-container text-md-on-secondary-container hover:bg-md-secondary-container/80 active:scale-95 transition-all duration-200 ease-md shrink-0"
                                title="Open GitHub profile"
                              >
                                <ExternalLink className="h-4 w-4" />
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

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    <FormField
                      control={githubForm.control}
                      name="githubRepoUrl"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="inline-flex items-center gap-1.5">
                            <GitBranch className="h-3.5 w-3.5 text-md-on-surface-variant shrink-0" />
                            Project Repository URL{" "}
                            <span className="text-xs text-md-on-surface-variant font-normal">(Optional)</span>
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
                          <FormLabel className="inline-flex items-center gap-1.5">
                            <Mail className="h-3.5 w-3.5 text-md-on-surface-variant shrink-0" />
                            Git Commit Email{" "}
                            <span className="text-xs text-md-on-surface-variant font-normal">(Optional)</span>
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

                  <div className="flex justify-end pt-2">
                    <Button
                      type="submit"
                      disabled={updateGithubMutation.isPending}
                      className="h-11 gap-2 min-w-[180px]"
                    >
                      {updateGithubMutation.isPending ? (
                        <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                      ) : (
                        <Github className="h-4 w-4 shrink-0" />
                      )}
                      {updateGithubMutation.isPending ? "Saving..." : "Save GitHub Profile"}
                    </Button>
                  </div>
                </form>
              </Form>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Password Tab */}
        <TabsContent value="password" className="mt-0">
          <Card>
            <CardHeader className="pb-4">
              <div className="flex items-start gap-4">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-md-tertiary-container text-md-on-tertiary-container">
                  <Lock className="h-6 w-6" />
                </div>
                <div className="min-w-0 space-y-1">
                  <CardTitle className="text-xl font-medium">Change Password</CardTitle>
                  <CardDescription>
                    Update your password to keep your account secure
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <Form {...passwordForm}>
                <form onSubmit={passwordForm.handleSubmit(onPasswordSubmit)} className="space-y-6">
                  <FormField
                    control={passwordForm.control}
                    name="currentPassword"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Current Password</FormLabel>
                        <FormControl>
                          <div className="relative">
                            <Input
                              type={showCurrentPassword ? "text" : "password"}
                              placeholder="Enter your current password"
                              className="pr-12"
                              {...field}
                            />
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              aria-label={showCurrentPassword ? "Hide current password" : "Show current password"}
                              onClick={() => setShowCurrentPassword((v) => !v)}
                              className="absolute right-2 top-1/2 -translate-y-1/2 h-9 w-9 text-md-on-surface-variant hover:text-md-primary"
                            >
                              {showCurrentPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                            </Button>
                          </div>
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    <FormField
                      control={passwordForm.control}
                      name="newPassword"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>New Password</FormLabel>
                          <FormControl>
                            <div className="relative">
                              <Input
                                type={showNewPassword ? "text" : "password"}
                                placeholder="Enter new password"
                                className="pr-12"
                                {...field}
                              />
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                aria-label={showNewPassword ? "Hide new password" : "Show new password"}
                                onClick={() => setShowNewPassword((v) => !v)}
                                className="absolute right-2 top-1/2 -translate-y-1/2 h-9 w-9 text-md-on-surface-variant hover:text-md-primary"
                              >
                                {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                              </Button>
                            </div>
                          </FormControl>
                          <FormDescription>
                            Password must be between 8 and 128 characters long.
                          </FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={passwordForm.control}
                      name="confirmPassword"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Confirm New Password</FormLabel>
                          <FormControl>
                            <div className="relative">
                              <Input
                                type={showConfirmPassword ? "text" : "password"}
                                placeholder="Re-enter new password"
                                className="pr-12"
                                {...field}
                              />
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                aria-label={showConfirmPassword ? "Hide confirm password" : "Show confirm password"}
                                onClick={() => setShowConfirmPassword((v) => !v)}
                                className="absolute right-2 top-1/2 -translate-y-1/2 h-9 w-9 text-md-on-surface-variant hover:text-md-primary"
                              >
                                {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                              </Button>
                            </div>
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>

                  <div className="flex justify-end pt-2">
                    <Button
                      type="submit"
                      className="h-11 gap-2 min-w-[170px]"
                      disabled={updatePasswordMutation.isPending}
                    >
                      {updatePasswordMutation.isPending ? (
                        <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                      ) : (
                        <Lock className="h-4 w-4 shrink-0" />
                      )}
                      {updatePasswordMutation.isPending ? "Updating..." : "Update Password"}
                    </Button>
                  </div>
                </form>
              </Form>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Notifications Tab */}
        <TabsContent value="notifications" className="mt-0">
          <Card>
            <CardHeader className="pb-4">
              <div className="flex items-start gap-4">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-md-secondary-container text-md-on-secondary-container">
                  <Bell className="h-6 w-6" />
                </div>
                <div className="min-w-0 space-y-1">
                  <CardTitle className="text-xl font-medium">Notification Preferences</CardTitle>
                  <CardDescription>
                    Manage how you receive notifications and updates
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {[
                {
                  id: "email-notifications",
                  key: "emailNotifications" as const,
                  label: "Email Notifications",
                  description: "Receive email notifications for important updates",
                },
                {
                  id: "project-updates",
                  key: "projectUpdates" as const,
                  label: "Project Updates",
                  description: "Notifications about changes to projects you're involved with",
                },
                {
                  id: "deadline-reminders",
                  key: "deadlineReminders" as const,
                  label: "Deadline Reminders",
                  description: "Receive reminders about upcoming project deadlines",
                },
                {
                  id: "system-announcements",
                  key: "systemAnnouncements" as const,
                  label: "System Announcements",
                  description: "Important announcements about the portal and university events",
                },
              ].map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-4 rounded-2xl bg-md-surface-container-low p-4 transition-colors duration-200 ease-md hover:bg-md-surface-container-high"
                >
                  <div className="min-w-0 space-y-0.5">
                    <Label htmlFor={item.id} className="text-sm font-medium text-md-on-surface cursor-pointer">
                      {item.label}
                    </Label>
                    <p className="text-xs sm:text-sm text-md-on-surface-variant">
                      {item.description}
                    </p>
                  </div>
                  <Switch
                    id={item.id}
                    checked={notificationSettings[item.key]}
                    onCheckedChange={() => handleNotificationChange(item.key)}
                  />
                </div>
              ))}
            </CardContent>
            <CardFooter className="pt-2 flex justify-end">
              <p className="inline-flex items-center gap-1.5 text-xs text-md-on-surface-variant">
                <CheckCircle2 className="h-3.5 w-3.5 text-md-primary shrink-0" />
                Notification settings are saved automatically
              </p>
            </CardFooter>
          </Card>
        </TabsContent>

        {/* Appearance Tab */}
        <TabsContent value="appearance" className="mt-0">
          <Card>
            <CardHeader className="pb-4">
              <div className="flex items-start gap-4">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-md-primary-container text-md-on-primary-container">
                  <Palette className="h-6 w-6" />
                </div>
                <div className="min-w-0 space-y-1">
                  <CardTitle className="text-xl font-medium">Appearance</CardTitle>
                  <CardDescription>
                    Customize the appearance of the application
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="rounded-3xl bg-md-surface-container-low p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-medium text-md-on-surface">Theme</h3>
                    <p className="text-sm text-md-on-surface-variant mt-0.5">
                      Select your preferred color scheme for the portal.
                    </p>
                  </div>
                  <Badge variant="secondary" className="self-start sm:self-center capitalize">
                    {theme === "system" ? "System preference" : `${theme} theme`}
                  </Badge>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                  <Button
                    variant={theme === "light" ? "default" : "outline"}
                    className="w-full h-12 gap-2 justify-center"
                    onClick={() => setTheme("light")}
                  >
                    <Sun className="h-4 w-4 shrink-0" />
                    Light
                  </Button>
                  <Button
                    variant={theme === "dark" ? "default" : "outline"}
                    className="w-full h-12 gap-2 justify-center"
                    onClick={() => setTheme("dark")}
                  >
                    <Moon className="h-4 w-4 shrink-0" />
                    Dark
                  </Button>
                  <Button
                    variant={theme === "system" ? "default" : "outline"}
                    className="w-full h-12 gap-2 justify-center"
                    onClick={() => setTheme("system")}
                  >
                    <Monitor className="h-4 w-4 shrink-0" />
                    System
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </MainLayout>
  );
}
