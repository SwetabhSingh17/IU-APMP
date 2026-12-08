import { Router, Request, Response } from "express";
import { DBStorage } from "../db-storage";
import { UserRole } from "@shared/schema";
import { requireRole } from "../auth";
import { isAuthenticatedRequest } from "./utils";

export function registerStatsRoutes(router: Router, storage: DBStorage) {
    // Get statistics for dashboard
    router.get("/api/stats", async (req: Request, res: Response) => {
        if (!isAuthenticatedRequest(req)) {
            return res.status(401).json({ message: "Unauthorized" });
        }

        try {
            let projects = await storage.getAllProjects();
            let topics = await storage.getAllTopics();
            let users = await storage.getAllUsers();
            
            const courseFilter = req.query.course as string | undefined;

            if (courseFilter) {
                projects = projects.filter(p => (p.student as any).course === courseFilter);
                topics = topics.filter(t => (t as any).course === courseFilter);
                // For users, only filter students by course (keep all supervisors, etc for stats if needed, or filter all)
                // The requirement is to filter student count. We can filter the users array.
                users = users.filter(u => u.role !== UserRole.STUDENT || (u as any).course === courseFilter);
            }

            const departmentStats = await storage.getDepartmentStats(courseFilter);

            const totalStudents = users.filter(u => u.role === UserRole.STUDENT).length;
            const totalProjects = projects.length;

            const stats = {
                totalProjects,
                approvedTopics: topics.filter(t => t.status === 'approved').length,
                pendingTopics: topics.filter(t => t.status === 'pending').length,
                unassignedStudents: users.filter(u =>
                    u.role === UserRole.STUDENT &&
                    !projects.some(p => p.student.id === u.id)
                ).length,
                averageProgress: projects.length > 0
                    ? Math.round(projects.reduce((sum, p) => sum + (p.progress || 0), 0) / projects.length)
                    : 0,
                departmentStats,
                projectPhases: {
                    topicSelection: totalStudents > 0 ? Math.round((totalProjects / totalStudents) * 100) : 0,
                    research: projects.length > 0 ? Math.round((projects.filter(p => p.progress >= 25).length / projects.length) * 100) : 0,
                    implementation: projects.length > 0 ? Math.round((projects.filter(p => p.progress >= 50).length / projects.length) * 100) : 0,
                    testing: projects.length > 0 ? Math.round((projects.filter(p => p.progress >= 80).length / projects.length) * 100) : 0
                }
            };

            res.json(stats);
        } catch (error) {
            console.error('Error fetching stats:', error);
            res.status(500).json({ error: 'Failed to fetch statistics' });
        }
    });

    // Department statistics
    router.get("/api/departments/stats", requireRole([UserRole.COORDINATOR, UserRole.ADMIN]), async (req: Request, res: Response) => {
        try {
            const courseFilter = req.query.course as string | undefined;
            const stats = await storage.getDepartmentStats(courseFilter);
            res.json(stats);
        } catch (error) {
            res.status(500).json({ message: "Failed to fetch department statistics" });
        }
    });

    // Get live recent activities
    router.get("/api/activities", async (req: Request, res: Response) => {
        if (!isAuthenticatedRequest(req)) {
            return res.status(401).json({ message: "Unauthorized" });
        }

        try {
            const courseFilter = req.query.course as string | undefined;
            const activities = await storage.getRecentActivities(courseFilter);
            res.json(activities);
        } catch (error) {
            console.error("Error fetching recent activities:", error);
            res.status(500).json({ message: "Failed to fetch recent activities" });
        }
    });
}
