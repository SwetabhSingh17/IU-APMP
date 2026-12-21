import { Router, Request, Response } from "express";
import { DBStorage } from "../db-storage";
import { UserRole, insertProjectTopicSchema } from "@shared/schema";
import { notifyUser } from "../websocket";
import { requireRole } from "../auth";
import { isAuthenticatedRequest, parsePositiveIntParam, sanitizeTopic } from "./utils";
import { z } from "zod";

const directTopicSchema = z.object({
    title: z.string().trim().min(1, "Title is required").max(300),
    description: z.string().trim().max(5000).nullable().optional(),
    technology: z.string().trim().min(1, "Technology is required").max(500),
    projectType: z.string().trim().min(1, "Project type is required").max(200),
    course: z.string().trim().transform(v => v.toUpperCase()).refine(v => v === "BCA" || v === "MCA", "Course must be either BCA or MCA"),
    estimatedComplexity: z.string().trim().min(1).max(50).optional(),
    facultyId: z.union([z.number().int().positive(), z.string().trim().regex(/^\d+$/).transform(Number)]).refine(n => Number.isSafeInteger(n) && n > 0, "Invalid faculty ID: must be a positive integer"),
}).strict();

const updateTopicSchema = z.object({
    title: z.string().trim().min(1).max(300).optional(),
    description: z.string().trim().max(5000).nullable().optional(),
    technology: z.string().trim().min(1).max(500).optional(),
    projectType: z.string().trim().min(1).max(200).optional(),
    course: z.enum(["BCA", "MCA"]).optional(),
    estimatedComplexity: z.string().trim().min(1).max(50).optional(),
    status: z.enum(["pending", "pending_supervisor", "approved", "rejected"]).optional(),
    feedback: z.string().trim().max(2000).nullable().optional(),
}).strict();

export function registerTopicRoutes(router: Router, storage: DBStorage) {
    // Get all pending topics
    router.get("/api/topics/pending", requireRole([UserRole.COORDINATOR, UserRole.ADMIN]), async (req: Request, res: Response) => {
        try {
            const topics = await storage.getPendingTopics();
            const courseFilter = req.query.course as string | undefined;
            const filtered = courseFilter ? topics.filter(t => (t as any).course === courseFilter) : topics;
            res.json(filtered.map(t => sanitizeTopic(t)));
        } catch (error) {
            res.status(500).json({ message: "Failed to fetch pending topics" });
        }
    });

    // Get all approved topics with strict program isolation and categorization for students
    // BCA students can only see BCA topics; MCA students can only see MCA topics
    router.get("/api/topics/approved", async (req: Request, res: Response) => {
        try {
            if (!isAuthenticatedRequest(req)) {
                return res.status(401).json({ message: "Unauthorized" });
            }

            const courseFilter = req.query.course as string | undefined;

            // If the requesting user is a student, strictly isolate by their enrolled course
            if (req.user?.role === UserRole.STUDENT) {
                // Disable public caching to prevent cross-course data leakage
                res.setHeader('Cache-Control', 'private, no-cache, no-store, must-revalidate');

                let topics = await storage.getApprovedTopics();
                const studentId = req.user.id;
                const rawCourse = (req.user as any).course;
                const studentCourse = typeof rawCourse === 'string' ? rawCourse.trim().toUpperCase() : null;

                // Strict course visibility rule: BCA students see only BCA; MCA students see only MCA
                if (studentCourse && (studentCourse === "BCA" || studentCourse === "MCA")) {
                    topics = topics.filter(t => ((t as any).course || '').trim().toUpperCase() === studentCourse);
                } else {
                    // If no course is assigned, expose no topics to prevent accidental information leak
                    topics = [];
                }

                // Check if the student or their group has already selected a topic
                const studentProjects = await storage.getStudentProjects(studentId);
                const hasSelectedTopic = studentProjects.length > 0;
                const myTopicId = hasSelectedTopic ? studentProjects[0].topicId : null;

                // Retrieve projects to identify topics already claimed by other groups
                const allProjects = await storage.getAllProjects();
                const takenTopicIds = allProjects
                    .filter(p => p.topicId !== myTopicId)
                    .map(p => p.topicId);

                // Categorize available vs taken topics
                const myTopic = myTopicId ? topics.find(t => t.id === myTopicId) : null;
                const availableTopics = topics.filter(
                    t => !takenTopicIds.includes(t.id) && t.id !== myTopicId
                );
                const takenTopics = topics.filter(
                    t => takenTopicIds.includes(t.id)
                );

                return res.json({
                    hasSelectedTopic,
                    myTopic: myTopic ? sanitizeTopic(myTopic) : undefined,
                    availableTopics: availableTopics.map(t => sanitizeTopic(t)),
                    takenTopics: takenTopics.map(t => sanitizeTopic(t))
                });
            } else {
                // Admins, coordinators, or supervisors: paginated response with optional course filter
                res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
                const normalizedCourse = typeof courseFilter === "string" ? courseFilter.trim().toUpperCase() : undefined;
                if (normalizedCourse && normalizedCourse !== "BCA" && normalizedCourse !== "MCA") {
                    return res.status(400).json({ message: "Course must be either BCA or MCA" });
                }
                const rawPage = Number.parseInt(String(req.query.page ?? ""), 10);
                const page = Number.isFinite(rawPage) && rawPage >= 1 ? rawPage : 1;
                const isAll = req.query.limit === 'all' || req.query.limit === 'none';
                const rawLimit = Number.parseInt(String(req.query.limit ?? ""), 10);
                const limit = isAll
                    ? 10000
                    : (Number.isFinite(rawLimit) && rawLimit >= 1 ? Math.min(rawLimit, 100) : 50);
                const paginatedTopics = await storage.getPaginatedApprovedTopics(isAll ? 1 : page, limit, normalizedCourse);
                res.json({
                    ...paginatedTopics,
                    data: paginatedTopics.data.map(t => sanitizeTopic(t)),
                });
            }
        } catch (error) {
            console.error("Error fetching approved topics:", error);
            res.status(500).json({ message: "Failed to fetch approved topics" });
        }
    });


    // Get all rejected topics
    router.get("/api/topics/rejected", requireRole([UserRole.COORDINATOR, UserRole.ADMIN]), async (req: Request, res: Response) => {
        try {
            const topics = await storage.getRejectedTopics();
            const courseFilter = req.query.course as string | undefined;
            const filtered = courseFilter ? topics.filter(t => (t as any).course === courseFilter) : topics;
            res.json(filtered.map(t => sanitizeTopic(t)));
        } catch (error) {
            res.status(500).json({ message: "Failed to fetch rejected topics" });
        }
    });

    // Get topics submitted by current supervisor
    router.get("/api/topics/my", requireRole([UserRole.SUPERVISOR]), async (req: Request, res: Response) => {
        if (!isAuthenticatedRequest(req)) {
            return res.status(401).json({ message: "Unauthorized" });
        }

        try {
            console.log("Fetching topics for supervisor:", req.user.id);
            const topics = await storage.getTopicsBySupervisor(req.user.id);
            const courseFilter = req.query.course as string | undefined;
            const filtered = courseFilter ? topics.filter(t => (t as any).course === courseFilter) : topics;
            console.log("Found topics:", filtered);
            res.json(filtered);
        } catch (error) {
            console.error("Error fetching topics:", error);
            res.status(500).json({ message: "Failed to fetch your topics" });
        }
    });

    // Get topics suggested by students for supervisor approval (MCA)
    router.get("/api/topics/supervisor-pending", requireRole([UserRole.SUPERVISOR]), async (req: Request, res: Response) => {
        if (!isAuthenticatedRequest(req)) {
            return res.status(401).json({ message: "Unauthorized" });
        }

        try {
            console.log("Fetching student-suggested topics for supervisor:", req.user.id);
            const topics = await storage.getTopicsForSupervisorApproval(req.user.id);
            res.json(topics.map(t => sanitizeTopic(t)));
        } catch (error) {
            console.error("Error fetching supervisor-pending topics:", error);
            res.status(500).json({ message: "Failed to fetch pending topics" });
        }
    });

    // Supervisor Endorse/Reject a topic
    router.patch("/api/topics/:id/supervisor-action", requireRole([UserRole.SUPERVISOR]), async (req: Request, res: Response) => {
        if (!isAuthenticatedRequest(req)) {
            return res.status(401).json({ message: "Unauthorized" });
        }

        try {
            const topicId = parsePositiveIntParam(req.params.id);
            if (!topicId) {
                return res.status(400).json({ message: "Invalid topic ID" });
            }
            const { action, feedback } = req.body; // action: 'endorse' | 'reject'

            if (!['endorse', 'reject'].includes(action)) {
                return res.status(400).json({ message: "Invalid action" });
            }

            const topic = await storage.getProjectTopic(topicId);
            if (!topic) {
                return res.status(404).json({ message: "Topic not found" });
            }
            if (topic.status !== "pending_supervisor") {
                return res.status(400).json({ message: "Topic is not pending supervisor approval" });
            }

            // Verify the supervisor is indeed assigned to the submitter's group
            const submitter = await storage.getUser(topic.submittedById);
            if (!submitter || !submitter.groupId) {
                return res.status(400).json({ message: "Submitter group not found" });
            }
            const group = await storage.getGroup(submitter.groupId);
            if (!group || group.supervisorId !== req.user.id) {
                return res.status(403).json({ message: "Not authorized to endorse this topic" });
            }

            const newStatus = action === 'endorse' ? 'pending' : 'rejected';
            
            const updatedTopic = await storage.updateProjectTopicStatus(topicId, newStatus, feedback || topic.feedback);

            // Notify the student
            notifyUser(submitter.id, {
                title: `Topic ${action === 'endorse' ? 'Endorsed' : 'Rejected'}`,
                message: `Your topic suggestion "${topic.title}" has been ${action === 'endorse' ? 'endorsed and sent to Coordinator' : 'rejected'}.`
            } as any);

            // If endorsed, notify coordinators (We fetch coordinators)
            if (action === 'endorse') {
               const allUsers = await storage.getAllUsers();
               const coordinatorsAndAdmins = allUsers.filter(u => u.role === UserRole.COORDINATOR || u.role === UserRole.ADMIN);
               for (const admin of coordinatorsAndAdmins) {
                   notifyUser(admin.id, {
                       title: "New Topic Endorsed",
                       message: `Supervisor ${req.user.firstName} ${req.user.lastName} has endorsed a new MCA topic: "${topic.title}".`
                   } as any);
               }
            }

            res.json(updatedTopic);
        } catch (error) {
            console.error("Error processing supervisor action:", error);
            res.status(500).json({ message: "Failed to process action" });
        }
    });

    // Get topics suggested by the current MCA student
    router.get("/api/topics/my-suggestions", requireRole([UserRole.STUDENT]), async (req: Request, res: Response) => {
        if (!isAuthenticatedRequest(req)) {
            return res.status(401).json({ message: "Unauthorized" });
        }
        try {
            // Note: student suggestions have `submittedById` set to the student
            const topics = await storage.getTopicsBySupervisor(req.user.id);
            res.json(topics);
        } catch (error) {
            console.error("Error fetching my suggestions:", error);
            res.status(500).json({ message: "Failed to fetch your suggestions" });
        }
    });

    // Get specific topic details with authentication, authorization, and course isolation
    router.get("/api/topics/:id", async (req: Request, res: Response) => {
        if (!isAuthenticatedRequest(req)) {
            return res.status(401).json({ message: "Unauthorized" });
        }

        const topicId = parsePositiveIntParam(req.params.id);
        if (!topicId) {
            return res.status(400).json({ message: "Invalid topic ID" });
        }

        try {
            const topic = await storage.getProjectTopic(topicId);
            if (!topic) {
                return res.status(404).json({ message: "Project topic not found" });
            }

            // If requester is a student, verify topic belongs to their academic program
            // and block viewing non-approved topics they did not submit
            if (req.user?.role === UserRole.STUDENT) {
                if (topic.status !== "approved" && topic.submittedById !== req.user.id) {
                    return res.status(403).json({
                        message: "Access denied: You can only view approved topics or your own submissions",
                    });
                }
                const studentCourse = (req.user as any).course;
                if (topic.course !== studentCourse) {
                    return res.status(403).json({
                        message: "Access denied: Topic belongs to a different academic program",
                    });
                }
            }

            res.json(sanitizeTopic(topic, { publicSubmittedBy: true }));
        } catch (error) {
            res.status(500).json({ message: "Failed to fetch topic" });
        }
    });

    // Student suggests a new topic (MCA only)
    router.post("/api/topics/suggest", requireRole([UserRole.STUDENT]), async (req: Request, res: Response) => {
        if (!isAuthenticatedRequest(req)) {
            return res.status(401).json({ message: "Unauthorized" });
        }

        try {
            // Check if user is MCA
            if ((req.user as any).course !== "MCA") {
                return res.status(403).json({ message: "Only MCA students can suggest topics" });
            }
            
            if (!req.user.groupId) {
                return res.status(400).json({ message: "You are not in a project team" });
            }

            // Check if student has a supervisor assigned
            const studentGroup = await storage.getGroup(req.user.groupId);
            if (!studentGroup) {
                return res.status(400).json({ message: "Project team not found" });
            }
            if (!studentGroup.supervisorId) {
                return res.status(400).json({ message: "Your team does not have a supervisor assigned yet" });
            }

            const { title, description, technology, projectType } = req.body;

            if (!title || !technology || !projectType) {
                return res.status(400).json({
                    message: "Missing required fields: title, technology, and projectType are required"
                });
            }

            // Note: status is set to pending_supervisor and course is MCA
            const topicData = {
                title,
                description,
                technology,
                projectType,
                course: "MCA",
                submittedById: req.user.id,
                status: "pending_supervisor"
            };

            const validatedData = insertProjectTopicSchema.parse(topicData);
            const topic = await storage.createProjectTopic({
                ...validatedData,
                status: "pending_supervisor"
            } as any);

            // Notify the assigned supervisor
            notifyUser(studentGroup.supervisorId, {
                title: "New Topic Suggestion",
                message: `An MCA team has suggested a new topic: "${title}". Please review it in your dashboard.`
            } as any);

            res.status(201).json(topic);
        } catch (error) {
            console.error("Error suggesting topic:", error);
            if (error instanceof z.ZodError) {
                return res.status(400).json({ message: "Invalid topic data", errors: error.errors });
            }
            res.status(500).json({ message: "Failed to suggest topic" });
        }
    });

    // Submit new topic
    router.post("/api/topics", requireRole([UserRole.SUPERVISOR]), async (req: Request, res: Response) => {
        console.log("POST /api/topics called");

        if (!isAuthenticatedRequest(req)) {
            console.log("Unauthorized request");
            return res.status(401).json({ message: "Unauthorized" });
        }

        try {
            console.log("Received topic data:", req.body);

            // Validate required fields
            const { title, description, technology, projectType, course, estimatedComplexity } = req.body;

            if (!title || !technology || !projectType || !course) {
                return res.status(400).json({
                    message: "Missing required fields: title, technology, projectType, and course are required"
                });
            }

            if (!["BCA", "MCA"].includes(course)) {
                return res.status(400).json({
                    message: "Course must be either BCA or MCA"
                });
            }

            // Prepare topic data with user ID
            const topicData = {
                title,
                description,
                technology,
                projectType,
                course,
                estimatedComplexity: estimatedComplexity || "Medium",
                submittedById: req.user.id,
            };

            console.log("Prepared topic data:", topicData);

            try {
                const validatedData = insertProjectTopicSchema.parse(topicData);
                console.log("Validated topic data:", validatedData);

                const topic = await storage.createProjectTopic(validatedData);
                console.log("Topic created:", topic);

                res.status(201).json(topic);
            } catch (validationError) {
                console.error("Validation error:", validationError);
                if (validationError instanceof z.ZodError) {
                    console.error("Zod validation errors:", validationError.errors);
                    return res.status(400).json({ message: "Invalid topic data", errors: validationError.errors });
                }
                throw validationError;
            }
        } catch (error) {
            console.error("Error creating topic:", error);
            if (error instanceof z.ZodError) {
                return res.status(400).json({ message: "Invalid topic data", errors: error.errors });
            }
            res.status(500).json({ message: "Failed to create topic" });
        }
    });

    // Direct topic creation by Coordinator and Admin with Faculty Assignment
    router.post("/api/topics/direct", requireRole([UserRole.COORDINATOR, UserRole.ADMIN]), async (req: Request, res: Response) => {
        if (!isAuthenticatedRequest(req)) {
            return res.status(401).json({ message: "Unauthorized" });
        }

        try {
            const parsed = directTopicSchema.safeParse(req.body);
            if (!parsed.success) {
                return res.status(400).json({
                    message: parsed.error.errors[0]?.message || "Invalid topic data",
                    errors: parsed.error.errors,
                });
            }

            const { title, description, technology, projectType, course: cleanCourse, estimatedComplexity, facultyId: parsedFacultyId } = parsed.data;

            const faculty = await storage.getUser(parsedFacultyId);
            if (!faculty) {
                return res.status(404).json({ message: "Selected faculty member not found" });
            }
            if (faculty.role !== UserRole.SUPERVISOR) {
                return res.status(400).json({ message: "Selected faculty member must have the supervisor role" });
            }

            const creatorName = `${req.user?.firstName || ''} ${req.user?.lastName || ''}`.trim();

            const topic = await storage.createDirectProjectTopic({
                title,
                description: description || null,
                technology,
                projectType,
                course: cleanCourse,
                estimatedComplexity: estimatedComplexity || "Medium",
                facultyId: parsedFacultyId,
                creatorName,
            });

            res.status(201).json(topic);
        } catch (error) {
            console.error("Error creating direct topic:", error);
            res.status(500).json({ message: "Failed to create topic" });
        }
    });

    // Update topic
    router.put("/api/topics/:id", requireRole([UserRole.SUPERVISOR, UserRole.COORDINATOR, UserRole.ADMIN]), async (req: Request, res: Response) => {
        if (!isAuthenticatedRequest(req)) {
            return res.status(401).json({ message: "Unauthorized" });
        }

        try {
            const topicId = parsePositiveIntParam(req.params.id);
            if (!topicId) {
                return res.status(400).json({ message: "Invalid topic ID" });
            }
            const parsed = updateTopicSchema.safeParse(req.body);
            if (!parsed.success) {
                return res.status(400).json({
                    message: parsed.error.errors[0]?.message || "Invalid topic update data",
                    errors: parsed.error.errors,
                });
            }

            const existingTopic = await storage.getProjectTopic(topicId);

            if (!existingTopic) {
                return res.status(404).json({ message: "Topic not found" });
            }

            const isPrivileged = req.user.role === UserRole.ADMIN || req.user.role === UserRole.COORDINATOR;

            if (!isPrivileged) {
                if (existingTopic.submittedById !== req.user.id) {
                    return res.status(403).json({ message: "You can only edit your own topics" });
                }

                if (existingTopic.status !== 'pending') {
                    return res.status(403).json({ message: "You can only edit pending topics" });
                }
            }

            const { title, description, technology, projectType, course, estimatedComplexity, status, feedback } = parsed.data;
            const updateFields: any = {};
            if (title !== undefined) updateFields.title = title;
            if (description !== undefined) updateFields.description = description;
            if (technology !== undefined) updateFields.technology = technology;
            if (projectType !== undefined) updateFields.projectType = projectType;
            if (course !== undefined) updateFields.course = course;
            if (estimatedComplexity !== undefined) updateFields.estimatedComplexity = estimatedComplexity;
            if (isPrivileged && status !== undefined) updateFields.status = status;
            if (isPrivileged && feedback !== undefined) updateFields.feedback = feedback;

            const updatedTopic = await storage.updateProjectTopic(topicId, updateFields);
            res.json(updatedTopic);
        } catch (error) {
            console.error("Error updating topic:", error);
            res.status(500).json({ message: "Failed to update topic" });
        }
    });

    // Approve topic
    router.post("/api/topics/:id/approve", requireRole([UserRole.COORDINATOR, UserRole.ADMIN]), async (req: Request, res: Response) => {
        try {
            const topicId = parsePositiveIntParam(req.params.id);
            if (!topicId) {
                return res.status(400).json({ message: "Invalid topic ID" });
            }
            const { feedback } = req.body;

            const topic = await storage.approveProjectTopic(topicId, feedback);
            if (!topic) {
                return res.status(404).json({ message: "Topic not found" });
            }

            // Auto-assign project for MCA student team members
            if (topic.course === 'MCA') {
                const submitter = await storage.getUser(topic.submittedById);
                // If it was submitted by a student, it means they suggested it for their team
                if (submitter && submitter.role === UserRole.STUDENT) {
                    try {
                        const membership = await storage.getUserGroupMembership(submitter.id);
                        const teamMembers = membership?.status === "accepted"
                            ? await storage.getAcceptedGroupMembers(membership.group.id)
                            : [submitter];
                        const targetMembers = teamMembers.length > 0 ? teamMembers : [submitter];

                        for (const member of targetMembers) {
                            const existingProjects = await storage.getStudentProjects(member.id);
                            if (existingProjects.length === 0) {
                                await storage.createStudentProject({
                                    studentId: member.id,
                                    topicId: topic.id
                                });
                            }
                            notifyUser(member.id, {
                                title: "Topic Finalized",
                                message: `Your team topic "${topic.title}" has been approved and your project is now active.`
                            } as any);
                        }
                    } catch (err) {
                        console.error("Failed to auto-assign project for MCA team:", err);
                        // Even if auto-assign fails, topic is still approved
                    }
                }
            }

            res.json(topic);
        } catch (error) {
            console.error("Error approving topic:", error);
            res.status(500).json({ message: "Failed to approve topic" });
        }
    });

    // Reject topic
    router.post("/api/topics/:id/reject", requireRole([UserRole.COORDINATOR, UserRole.ADMIN]), async (req: Request, res: Response) => {
        try {
            const topicId = parsePositiveIntParam(req.params.id);
            if (!topicId) {
                return res.status(400).json({ message: "Invalid topic ID" });
            }
            const { feedback } = req.body;

            const topic = await storage.rejectProjectTopic(topicId, feedback);
            if (!topic) {
                return res.status(404).json({ message: "Topic not found" });
            }

            res.json(topic);
        } catch (error) {
            res.status(500).json({ message: "Failed to reject topic" });
        }
    });

    // Mark topic as pending (revert approval)
    router.post("/api/topics/:id/mark-pending", requireRole([UserRole.COORDINATOR, UserRole.ADMIN]), async (req: Request, res: Response) => {
        try {
            const topicId = parsePositiveIntParam(req.params.id);
            if (!topicId) {
                return res.status(400).json({ message: "Invalid topic ID" });
            }
            const topic = await storage.updateProjectTopicStatus(topicId, "pending");
            if (!topic) {
                return res.status(404).json({ message: "Topic not found" });
            }
            res.json(topic);
        } catch (error) {
            res.status(500).json({ message: "Failed to mark topic as pending" });
        }
    });

    // Delete topic (soft-delete)
    router.delete("/api/topics/:id", requireRole([UserRole.COORDINATOR, UserRole.ADMIN, UserRole.SUPERVISOR]), async (req: Request, res: Response) => {
        if (!isAuthenticatedRequest(req)) {
            return res.status(401).json({ message: "Unauthorized" });
        }

        try {
            const topicId = parsePositiveIntParam(req.params.id);
            if (!topicId) {
                return res.status(400).json({ message: "Invalid topic ID" });
            }
            const topic = await storage.getProjectTopic(topicId);
            if (!topic) {
                return res.status(404).json({ message: "Topic not found" });
            }

            // Supervisors can only delete their own unallotted pending topics
            if (req.user.role === UserRole.SUPERVISOR) {
                if (topic.submittedById !== req.user.id) {
                    return res.status(403).json({ message: "You can only delete your own topics" });
                }
                if (topic.status !== "pending") {
                    return res.status(403).json({ message: "You can only delete pending topics" });
                }
                const isAllotted = await storage.isTopicAllotted(topicId);
                if (isAllotted) {
                    return res.status(409).json({ message: "Cannot delete a topic that is already allotted to a team" });
                }
            }

            const success = await storage.deleteProjectTopic(topicId);
            if (!success) {
                return res.status(500).json({ message: "Failed to delete topic" });
            }

            res.json({ success: true, message: "Topic deleted successfully" });
        } catch (error) {
            console.error("Error deleting topic:", error);
            res.status(500).json({ message: "Failed to delete topic" });
        }
    });
}
