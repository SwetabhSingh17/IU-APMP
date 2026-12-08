import { Router, Request, Response } from "express";
import { DBStorage } from "../db-storage";
import { UserRole } from "@shared/schema";
import { isAuthenticatedRequest } from "./utils";
import { z } from "zod";

const updateProfileSchema = z.object({
    firstName: z.string().trim().min(1, "First name is required"),
    lastName: z.string().trim().min(1, "Last name is required"),
    email: z.string().trim().email("Invalid email address"),
    prefix: z.string().trim().nullable().optional(),
    mobile: z.string().trim().nullable().optional(),
});

export function registerUserRoutes(router: Router, storage: DBStorage) {
    // Get user profile
    router.get("/api/profile", async (req: Request, res: Response) => {
        if (!isAuthenticatedRequest(req)) {
            return res.status(401).json({ message: "Unauthorized" });
        }

        try {
            const profile = await storage.getUserProfile(req.user.id);
            res.json(profile);
        } catch (error) {
            res.status(500).json({ message: "Failed to fetch profile" });
        }
    });

    // Update user profile
    router.put("/api/profile", async (req: Request, res: Response) => {
        if (!isAuthenticatedRequest(req)) {
            return res.status(401).json({ message: "Unauthorized" });
        }

        try {
            const parsed = updateProfileSchema.safeParse(req.body);
            if (!parsed.success) {
                return res.status(400).json({ message: "Invalid profile data", errors: parsed.error.errors });
            }
            const updatedProfile = await storage.updateUserProfile(req.user.id, parsed.data as any);
            if (!updatedProfile) {
                return res.status(404).json({ message: "User not found" });
            }
            const { password, ...userWithoutPassword } = updatedProfile;
            res.json(userWithoutPassword);
        } catch (error) {
            res.status(500).json({ message: "Failed to update profile" });
        }
    });

    // Notification Preferences
    router.get("/api/user/notifications", async (req: Request, res: Response) => {
        if (!req.isAuthenticated()) {
            return res.status(401).json({ message: "Unauthorized" });
        }

        try {
            const preferences = await storage.getUserNotificationPreferences((req.user as any).id);
            res.json(preferences);
        } catch (error) {
            res.status(500).json({ message: "Failed to fetch notification preferences" });
        }
    });

    router.patch("/api/user/notifications", async (req: Request, res: Response) => {
        if (!req.isAuthenticated()) {
            return res.status(401).json({ message: "Unauthorized" });
        }

        try {
            const { emailNotifications, projectUpdates, deadlineReminders, systemAnnouncements } = req.body;
            const preferences = {
                emailNotifications: emailNotifications !== false,
                projectUpdates: projectUpdates !== false,
                deadlineReminders: deadlineReminders !== false,
                systemAnnouncements: systemAnnouncements !== false,
            };
            const updated = await storage.updateUserNotificationPreferences((req.user as any).id, preferences);
            res.json({ message: "Notification preferences updated", preferences: updated });
        } catch (error) {
            res.status(500).json({ message: "Failed to update notification preferences" });
        }
    });

    // Get all supervisors (authenticated users only — students need this
    // when forming teams). Returns a safe projection: never usernames,
    // password hashes, or enrollment numbers.
    router.get("/api/supervisors", async (req: Request, res: Response) => {
        if (!isAuthenticatedRequest(req)) {
            return res.status(401).json({ message: "Unauthorized" });
        }

        try {
            const supervisors = await storage.getUsersByRole(UserRole.SUPERVISOR);
            const safeSupervisors = supervisors.map(({ id, firstName, lastName, email, prefix, department, designation }) => ({
                id, firstName, lastName, email, prefix, department, designation
            }));
            res.json(safeSupervisors);
        } catch (error) {
            console.error("Error fetching supervisors:", error);
            res.status(500).json({ message: "Failed to fetch supervisors" });
        }
    });

    // Get all students
    router.get("/api/students", async (req: Request, res: Response) => {
        if (!isAuthenticatedRequest(req)) {
            return res.status(401).json({ message: "Unauthorized" });
        }
        try {
            const course = req.query.course as string | undefined;
            let students = await storage.getUsersByRole(UserRole.STUDENT);
            
            if (course) {
                students = students.filter(s => s.course === course);
            }

            // Return data with contact information for privileged roles (Admin, Coordinator, Supervisor)
            const isPrivileged = [UserRole.ADMIN, UserRole.COORDINATOR, UserRole.SUPERVISOR].includes(req.user.role as UserRole);
            const supervisedStudentIds = req.user.role === UserRole.SUPERVISOR
                ? await storage.getSupervisedStudentIds(req.user.id)
                : null;

            const safeStudents = students.map(({
                id,
                firstName,
                lastName,
                enrollmentNumber,
                course,
                groupId,
                mobile,
                githubUsername,
                githubProfileUrl,
                githubRepoUrl,
            }) => {
                const canViewGithub = supervisedStudentIds === null || supervisedStudentIds.has(id);
                return {
                    id,
                    firstName,
                    lastName,
                    enrollmentNumber,
                    course,
                    groupId,
                    mobile: isPrivileged ? mobile : undefined,
                    githubUsername: canViewGithub ? githubUsername : undefined,
                    githubProfileUrl: canViewGithub ? githubProfileUrl : undefined,
                    githubRepoUrl: canViewGithub ? githubRepoUrl : undefined,
                };
            });

            res.json(safeStudents);
        } catch (error) {
            console.error("Error fetching students:", error);
            res.status(500).json({ message: "Failed to fetch students" });
        }
    });
}
