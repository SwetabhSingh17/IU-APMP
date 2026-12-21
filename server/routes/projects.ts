import { Router, Request, Response } from "express";
import { DBStorage } from "../db-storage";
import { UserRole, insertProjectAssessmentSchema } from "@shared/schema";
import { requireRole } from "../auth";
import { isAuthenticatedRequest, parsePositiveIntParam, sanitizeProject, sanitizeTopic, sanitizeUser } from "./utils";
import { z } from "zod";

const assessmentBodySchema = z.object({
    score: z.number().int("Score must be an integer").min(0, "Score must be at least 0").max(100, "Score cannot exceed 100"),
    feedback: z.string().trim().max(5000).nullable().optional(),
}).strict();

export function registerProjectRoutes(router: Router, storage: DBStorage) {
    // Get projects for current student
    router.get("/api/projects/my", requireRole([UserRole.STUDENT]), async (req: Request, res: Response) => {
        if (!isAuthenticatedRequest(req)) {
            return res.status(401).json({ message: "Unauthorized" });
        }

        try {
            const projects = await storage.getStudentProjects(req.user.id);
            res.json(projects.map(p => sanitizeProject(p)));
        } catch (error) {
            res.status(500).json({ message: "Failed to fetch your projects" });
        }
    });

    // Student selects a topic
    router.post("/api/projects", requireRole([UserRole.STUDENT]), async (req: Request, res: Response) => {
        if (!isAuthenticatedRequest(req)) {
            return res.status(401).json({ message: "Unauthorized" });
        }

        try {
            const parsedTopicId = parsePositiveIntParam(
                req.body?.topicId !== undefined && req.body?.topicId !== null ? String(req.body.topicId) : undefined
            );

            if (!parsedTopicId) {
                return res.status(400).json({ message: "Valid Topic ID is required" });
            }

            const project = await storage.selectProjectTopic(req.user.id, parsedTopicId);
            return res.status(201).json(project);
        } catch (error: any) {
            console.error("Error creating project:", error);
            const statusCode = typeof error?.status === "number" ? error.status : 500;
            if (statusCode >= 400 && statusCode < 500 && error instanceof Error) {
                return res.status(statusCode).json({ message: error.message });
            }
            res.status(500).json({ message: "Failed to select topic" });
        }
    });

    // Get all projects (for coordinators, admins, and supervisors)
    router.get("/api/projects", requireRole([UserRole.COORDINATOR, UserRole.ADMIN, UserRole.SUPERVISOR]), async (req: Request, res: Response) => {
        if (!isAuthenticatedRequest(req)) {
            return res.status(401).json({ message: "Unauthorized" });
        }

        try {
            const rawCourse = typeof req.query.course === "string" ? req.query.course.trim().toUpperCase() : undefined;
            if (rawCourse && rawCourse !== "BCA" && rawCourse !== "MCA") {
                return res.status(400).json({ message: "Course must be either BCA or MCA" });
            }
            const courseFilter = rawCourse;
            const rawPage = Number.parseInt(String(req.query.page ?? ""), 10);
            const page = Number.isFinite(rawPage) && rawPage >= 1 ? rawPage : 1;
            const isAll = req.query.limit === "all";
            const rawLimit = Number.parseInt(String(req.query.limit ?? ""), 10);
            const limit = isAll
                ? 10000
                : (Number.isFinite(rawLimit) && rawLimit >= 1 ? Math.min(rawLimit, 100) : 50);
            const effectivePage = isAll ? 1 : page;

            if (req.user.role === UserRole.SUPERVISOR) {
                const supervisedStudentIds = await storage.getSupervisedStudentIds(req.user.id);
                const allProjects = await storage.getAllProjects(courseFilter);
                const scopedProjects = allProjects.filter(p =>
                    supervisedStudentIds.has(p.studentId) ||
                    p.supervisor?.id === req.user.id ||
                    p.topic?.submittedById === req.user.id
                );
                const total = scopedProjects.length;
                const totalPages = Math.ceil(total / limit);
                const offset = (effectivePage - 1) * limit;
                const data = scopedProjects.slice(offset, offset + limit).map(p => sanitizeProject(p));
                return res.json({ data, total, page: effectivePage, limit, totalPages });
            }

            const paginatedProjects = await storage.getPaginatedProjects(effectivePage, limit, courseFilter);
            res.json({
                ...paginatedProjects,
                data: paginatedProjects.data.map(p => sanitizeProject(p)),
            });
        } catch (error) {
            console.error("Error fetching projects:", error);
            res.status(500).json({ message: "Failed to fetch projects" });
        }
    });

    // Get supervisor's own submitted topics with team details
    // Returns each topic with allotment status and the team that picked it
    router.get("/api/projects/supervisor/my-topics", requireRole([UserRole.SUPERVISOR]), async (req: Request, res: Response) => {
        if (!isAuthenticatedRequest(req)) {
            return res.status(401).json({ message: "Unauthorized" });
        }

        try {
            const results = await storage.getSupervisorTopicsWithTeams(req.user.id);
            res.json(results);
        } catch (error) {
            console.error('Error fetching supervisor topics with teams:', error);
            res.status(500).json({ message: "Failed to fetch your topics" });
        }
    });

    // Get projects for supervisor
    router.get("/api/projects/supervisor", requireRole([UserRole.SUPERVISOR]), async (req: Request, res: Response) => {
        if (!isAuthenticatedRequest(req)) {
            return res.status(401).json({ message: "Unauthorized" });
        }

        try {
            const course = req.query.course as string | undefined;
            const allProjects = await storage.getAllProjects(course);

            const supervisorProjects = allProjects.filter(project => {
                if (project.supervisor?.id) {
                    return project.supervisor.id === req.user.id;
                }
                return project.topic?.submittedById === req.user.id;
            });

            res.json(supervisorProjects.map(p => sanitizeProject(p)));
        } catch (error) {
            console.error('Error fetching supervisor projects:', error);
            res.status(500).json({ message: "Failed to fetch supervisor projects" });
        }
    });


    // Create or update assessment
    router.post("/api/projects/:id/assess", requireRole([UserRole.SUPERVISOR, UserRole.COORDINATOR]), async (req: Request, res: Response) => {
        if (!isAuthenticatedRequest(req)) {
            return res.status(401).json({ message: "Unauthorized" });
        }

        try {
            const projectId = parsePositiveIntParam(req.params.id);
            if (!projectId) {
                return res.status(400).json({ message: "Invalid project ID" });
            }

            // Validate input data strictly (score must be integer 0..100)
            const bodyParsed = assessmentBodySchema.safeParse(req.body);
            if (!bodyParsed.success) {
                return res.status(400).json({ message: "Invalid assessment data", errors: bodyParsed.error.errors });
            }

            const validatedData = insertProjectAssessmentSchema.parse({
                score: bodyParsed.data.score,
                feedback: bodyParsed.data.feedback,
                projectId,
                supervisorId: req.user.id
            });

            // Check if project exists
            const project = await storage.getStudentProject(projectId);
            if (!project) {
                return res.status(404).json({ message: "Project not found" });
            }

            if (req.user.role === UserRole.SUPERVISOR) {
                const isAssigned = await storage.isSupervisorForProject(req.user.id, project);
                if (!isAssigned) {
                    return res.status(403).json({ message: "You are not authorized to assess this project" });
                }
            }

            // Check if assessment already exists
            const existingAssessment = await storage.getProjectAssessment(projectId, req.user.id);

            let assessment;
            if (existingAssessment) {
                // Update existing assessment
                assessment = await storage.updateProjectAssessment(existingAssessment.id, validatedData);
            } else {
                // Create new assessment
                assessment = await storage.createProjectAssessment(validatedData);
            }

            res.status(201).json(assessment);
        } catch (error) {
            if (error instanceof z.ZodError) {
                return res.status(400).json({ message: "Invalid assessment data", errors: error.errors });
            }
            console.error("Error saving assessment:", error);
            res.status(500).json({ message: "Failed to save assessment" });
        }
    });

    // Get project assessments
    router.get("/api/projects/:id/assessments", async (req: Request, res: Response) => {
        if (!isAuthenticatedRequest(req)) {
            return res.status(401).json({ message: "Unauthorized" });
        }

        try {
            const projectId = parsePositiveIntParam(req.params.id);
            if (!projectId) {
                return res.status(400).json({ message: "Invalid project ID" });
            }

            // Check if project exists
            const project = await storage.getStudentProject(projectId);
            if (!project) {
                return res.status(404).json({ message: "Project not found" });
            }

            // Check if user is authorized to view assessments
            let isAuthorized =
                req.user.role === UserRole.ADMIN ||
                req.user.role === UserRole.COORDINATOR ||
                (req.user.role === UserRole.STUDENT && req.user.id === project.studentId);

            if (!isAuthorized && req.user.role === UserRole.SUPERVISOR) {
                isAuthorized = await storage.isSupervisorForProject(req.user.id, project);
            }

            if (!isAuthorized) {
                return res.status(403).json({ message: "You are not authorized to view these assessments" });
            }

            const assessments = await storage.getProjectAssessments(projectId);
            res.json(assessments);
        } catch (error) {
            res.status(500).json({ message: "Failed to fetch assessments" });
        }
    });

    // Search and generate reports
    router.get("/api/reports/search", requireRole([UserRole.COORDINATOR, UserRole.ADMIN]), async (req: Request, res: Response) => {
        try {
            const {
                projectName,
                supervisorName,
                studentName,
                enrollmentNumber,
                department,
                status
            } = req.query;

            const projects = await storage.searchProjects({
                projectName: projectName as string,
                supervisorName: supervisorName as string,
                studentName: studentName as string,
                enrollmentNumber: enrollmentNumber as string,
                department: department as string,
                status: status as string
            });

            res.json(projects.map(p => sanitizeProject(p)));
        } catch (error) {
            res.status(500).json({ message: "Failed to search projects" });
        }
    });

    // Generate a detailed project report for a specific project
    router.get("/api/reports/projects/:id", requireRole([UserRole.COORDINATOR, UserRole.ADMIN, UserRole.SUPERVISOR]), async (req: Request, res: Response) => {
        if (!isAuthenticatedRequest(req)) {
            return res.status(401).json({ message: "Unauthorized" });
        }

        try {
            const projectId = parsePositiveIntParam(req.params.id);
            if (!projectId) {
                return res.status(400).json({ message: "Invalid project ID" });
            }

            // Get project details
            const project = await storage.getStudentProject(projectId);
            if (!project) {
                return res.status(404).json({ message: "Project not found" });
            }

            if (req.user.role === UserRole.SUPERVISOR) {
                const isAssigned = await storage.isSupervisorForProject(req.user.id, project);
                if (!isAssigned) {
                    return res.status(403).json({ message: "You are not authorized to view this project report" });
                }
            }

            // Get topic details
            const topic = await storage.getProjectTopic(project.topicId);

            // Get student details
            const student = await storage.getUser(project.studentId);
            if (!student) {
                return res.status(404).json({ message: "Student not found" });
            }

            // Get supervisor details (group mentor first, then topic proposer)
            const group = student.groupId ? await storage.getGroup(student.groupId) : undefined;
            const resolvedSupervisorId = group?.supervisorId || topic?.submittedById;
            const supervisor = resolvedSupervisorId ? await storage.getUser(resolvedSupervisorId) : null;

            // Get milestones
            const milestones = await storage.getProjectMilestones(projectId);

            // Get assessments
            const assessments = await storage.getProjectAssessments(projectId);

            // Compile report with sanitized user records (including topic.submittedBy)
            const report = {
                project,
                topic: sanitizeTopic(topic),
                student: sanitizeUser(student),
                supervisor: supervisor ? sanitizeUser(supervisor) : null,
                milestones,
                assessments,
                generatedAt: new Date(),
            };

            res.json(report);
        } catch (error) {
            res.status(500).json({ message: "Failed to generate project report" });
        }
    });

    // Update project progress
    // Authorization: the project owner (student), the supervising faculty
    // (topic proposer or group supervisor), or Coordinator/Admin.
    router.put('/api/projects/:id/progress', async (req: Request, res: Response) => {
        if (!isAuthenticatedRequest(req)) {
            return res.status(401).json({ error: 'Unauthorized' });
        }

        const projectId = parsePositiveIntParam(req.params.id);
        if (!projectId) {
            return res.status(400).json({ error: 'Invalid project ID' });
        }
        const { progress } = req.body;

        if (typeof progress !== 'number' || progress < 0 || progress > 100) {
            return res.status(400).json({ error: 'Invalid progress value' });
        }

        try {
            const project = await storage.getStudentProject(projectId);
            if (!project) {
                return res.status(404).json({ error: 'Project not found' });
            }

            let isAuthorized = req.user.role === UserRole.ADMIN || req.user.role === UserRole.COORDINATOR;

            if (!isAuthorized && req.user.role === UserRole.STUDENT) {
                isAuthorized = req.user.id === project.studentId;
            }

            if (!isAuthorized && req.user.role === UserRole.SUPERVISOR) {
                isAuthorized = await storage.isSupervisorForProject(req.user.id, project);
            }

            if (!isAuthorized) {
                return res.status(403).json({ error: 'You are not authorized to update this project' });
            }

            const updatedProject = await storage.updateStudentProject(projectId, {
                progress
            } as any);

            res.json(updatedProject);
        } catch (error) {
            console.error('Error updating progress:', error);
            res.status(500).json({ error: 'Failed to update progress' });
        }
    });
}
