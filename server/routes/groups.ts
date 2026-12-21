import { Router, Request, Response } from "express";
import { DBStorage } from "../db-storage";
import { UserRole } from "@shared/schema";
import { requireRole } from "../auth";
import { isAuthenticatedRequest, parsePositiveIntParam, sanitizeTopic } from "./utils";
import { z } from "zod";

const VALID_COURSES = ["BCA", "MCA"] as const;

function normalizeCourse(raw: unknown): "BCA" | "MCA" | null {
    if (typeof raw !== "string") return null;
    const upper = raw.trim().toUpperCase();
    return upper === "BCA" || upper === "MCA" ? upper : null;
}

const createGroupSchema = z.object({
    name: z.string().trim().min(1, "Team name is required").max(150),
    description: z.string().trim().max(2000).nullable().optional(),
    supervisorId: z.union([z.number().int().nonnegative(), z.string(), z.null()]).optional(),
    enrollmentNumbers: z.array(z.string().trim().min(1)).max(10).optional().default([]),
}).strict();

const updateGroupMembersSchema = z.object({
    enrollmentNumbers: z.array(z.string().trim().min(1)).max(10),
}).strict();

const updateGroupTopicSchema = z.object({
    topicId: z.union([
        z.number().int().positive("Valid Topic ID is required"),
        z.string().trim().regex(/^\d+$/, "Invalid Topic ID").transform(Number),
    ]).refine((n) => Number.isSafeInteger(n) && n > 0, "Invalid Topic ID"),
    updateSupervisor: z.boolean().optional(),
}).strict();

const updateGroupSchema = z.object({
    name: z.string().trim().min(1, "Team name cannot be empty").max(150).optional(),
    description: z.string().trim().max(2000).nullable().optional(),
    course: z.enum(VALID_COURSES).optional(),
}).strict();

const addGroupMemberSchema = z.object({
    enrollmentNumber: z.string().trim().min(1).max(100).optional(),
    userId: z.number().int().positive("userId must be a positive integer").optional(),
}).strict().refine(
    (val) => val.userId !== undefined || val.enrollmentNumber !== undefined,
    "Either userId or enrollmentNumber is required"
);

async function getGroupActiveTopic(storage: DBStorage, groupId: number) {
    const members = await storage.getStudentGroupMembers(groupId);
    for (const member of members) {
        const sp = await storage.getStudentProjects(member.id);
        if (sp.length > 0 && sp[0].topicId) {
            const topic = await storage.getProjectTopic(sp[0].topicId);
            if (topic) return topic;
        }
    }
    return null;
}

export function registerGroupRoutes(router: Router, storage: DBStorage) {
    // Create a new student group
    router.post("/api/student-groups", requireRole([UserRole.STUDENT, UserRole.ADMIN, UserRole.COORDINATOR]), async (req: Request, res: Response) => {
        if (!isAuthenticatedRequest(req)) {
            return res.status(401).json({ message: "Unauthorized" });
        }

        try {
            const parsed = createGroupSchema.safeParse(req.body);
            if (!parsed.success) {
                return res.status(400).json({
                    message: parsed.error.errors[0]?.message || "Invalid team data",
                    errors: parsed.error.errors,
                });
            }

            const { name, description, supervisorId, enrollmentNumbers } = parsed.data;
            const isStudent = req.user.role === UserRole.STUDENT;

            // Validate that the student is not already in a group
            if (isStudent) {
                const existingGroup = await storage.getUserGroup(req.user.id);
                if (existingGroup) {
                    return res.status(400).json({ message: "You are already in a team" });
                }
            }

            // Validate supervisor exists if provided (supervisor is allotted after picking topic)
            let parsedSupervisorId: number | null = null;
            if (supervisorId !== undefined && supervisorId !== null && supervisorId !== "" && supervisorId !== "none" && supervisorId !== "0" && supervisorId !== 0) {
                const sidStr = String(supervisorId).trim();
                if (!/^\d+$/.test(sidStr)) {
                    return res.status(400).json({ message: "Invalid supervisor mentor" });
                }
                const sid = Number.parseInt(sidStr, 10);
                if (!Number.isSafeInteger(sid) || sid <= 0) {
                    return res.status(400).json({ message: "Invalid supervisor mentor" });
                }
                const supervisor = await storage.getUser(sid);
                if (!supervisor || supervisor.role !== UserRole.SUPERVISOR) {
                    return res.status(400).json({ message: "Invalid supervisor mentor" });
                }
                parsedSupervisorId = sid;
            }

            // Normalize and deduplicate invited enrollment numbers; exclude creator's own enrollment if sent
            const creatorEnrollment = isStudent ? (req.user as any).enrollmentNumber?.trim() : undefined;
            const cleanedEnrollments = Array.from(
                new Set(
                    enrollmentNumbers
                        .map((e) => e.trim())
                        .filter((e) => e.length > 0 && (!creatorEnrollment || e !== creatorEnrollment))
                )
            );

            // If created by a student, they are part of the team
            const totalSize = cleanedEnrollments.length + (isStudent ? 1 : 0);

            let teamCourse: "BCA" | "MCA" | null = isStudent ? normalizeCourse((req.user as any).course) : null;
            if (isStudent && !teamCourse) {
                return res.status(400).json({ message: "A valid course (BCA or MCA) must be assigned to your account before creating a team." });
            }

            const students = [];
            for (const en of cleanedEnrollments) {
                const student = await storage.getUserByEnrollmentNumber(en);
                if (!student || student.role !== UserRole.STUDENT) {
                    return res.status(400).json({ message: `Invalid student enrollment number: ${en}` });
                }
                students.push(student);
            }

            // If Admin/Coordinator creates, determine course from first student
            if (!isStudent) {
                if (students.length === 0) {
                    return res.status(400).json({ message: "Admin/Coordinator must add at least one student to create a team." });
                }
                teamCourse = normalizeCourse(students[0].course);
                if (!teamCourse) {
                    return res.status(400).json({ message: `Student ${students[0].firstName} ${students[0].lastName} does not have a valid course (BCA or MCA) assigned.` });
                }
            }

            if (!teamCourse) {
                return res.status(400).json({ message: "Team course must be either BCA or MCA." });
            }

            // Validate all students have a valid course strictly matching teamCourse
            for (const student of students) {
                const studentCourse = normalizeCourse(student.course);
                if (!studentCourse) {
                    return res.status(400).json({
                        message: `Student ${student.firstName} ${student.lastName} does not have a valid course (BCA or MCA) assigned.`
                    });
                }
                if (studentCourse !== teamCourse) {
                    return res.status(400).json({
                        message: `Student ${student.firstName} ${student.lastName} is in a different course (${studentCourse}) and cannot be added to a ${teamCourse} team.`
                    });
                }
            }

            // Check size constraints (always enforced because teamCourse is strictly BCA or MCA)
            if (teamCourse === "BCA") {
                if (isStudent && (totalSize < 2 || totalSize > 5)) {
                    return res.status(400).json({ message: "BCA student teams must have between 2 and 5 members." });
                } else if (!isStudent && (totalSize < 1 || totalSize > 5)) {
                    return res.status(400).json({ message: "BCA student teams must have between 1 and 5 members." });
                }
            } else if (teamCourse === "MCA") {
                if (totalSize < 1 || totalSize > 2) {
                    return res.status(400).json({ message: "MCA student teams must have 1 or 2 members." });
                }
            }

            // Check if any student is already in a group
            for (const student of students) {
                const studentGroup = await storage.getUserGroup(student.id);
                if (studentGroup) {
                    return res.status(400).json({
                        message: `Student ${student.firstName} ${student.lastName} is already in a team`
                    });
                }
            }

            const maxSize = teamCourse === "BCA" ? 5 : 2;

            // Create the group with invites
            const group = await storage.createStudentGroup({
                name,
                description: description ?? null,
                supervisorId: parsedSupervisorId,
                maxSize,
                course: teamCourse
            } as any, req.user.id, cleanedEnrollments, !isStudent);

            res.status(201).json(group);
        } catch (error) {
            console.error("Error creating student group:", error);
            res.status(500).json({ message: "Failed to create student group" });
        }
    });

    // Update team members directly (Admin and Coordinator only)
    router.patch("/api/student-groups/:groupId/members", requireRole([UserRole.ADMIN, UserRole.COORDINATOR]), async (req: Request, res: Response) => {
        if (!isAuthenticatedRequest(req)) {
            return res.status(401).json({ message: "Unauthorized" });
        }

        try {
            const groupId = parsePositiveIntParam(req.params.groupId);
            if (!groupId) return res.status(400).json({ message: "Invalid team ID" });

            const parsed = updateGroupMembersSchema.safeParse(req.body);
            if (!parsed.success) {
                return res.status(400).json({
                    message: parsed.error.errors[0]?.message || "Invalid enrollment numbers payload",
                    errors: parsed.error.errors,
                });
            }

            const dedupedEnrollments = Array.from(new Set(parsed.data.enrollmentNumbers));

            const group = await storage.getGroup(groupId);
            if (!group) return res.status(404).json({ message: "Team not found" });

            // Enforce group.course === student.course === topic.course
            let teamCourse = normalizeCourse(group.course);
            const activeTopic = await getGroupActiveTopic(storage, groupId);
            const activeTopicCourse = activeTopic ? normalizeCourse(activeTopic.course) : null;
            if (activeTopic && activeTopicCourse && teamCourse && activeTopicCourse !== teamCourse) {
                return res.status(400).json({ message: `Team course (${teamCourse}) does not match allotted topic course (${activeTopicCourse}).` });
            }

            // Validate all enrollment numbers are students of the same course
            for (const en of dedupedEnrollments) {
                const student = await storage.getUserByEnrollmentNumber(en);
                if (!student || student.role !== UserRole.STUDENT) {
                    return res.status(400).json({ message: `Invalid student enrollment number: ${en}` });
                }
                const studentCourse = normalizeCourse(student.course);
                if (!studentCourse) {
                    return res.status(400).json({ message: `Student ${student.firstName} ${student.lastName} does not have a valid course (BCA or MCA) assigned.` });
                }
                if (!teamCourse) {
                    teamCourse = studentCourse;
                } else if (studentCourse !== teamCourse) {
                    return res.status(400).json({
                        message: `Student ${student.firstName} ${student.lastName} is in a different course (${studentCourse}) and cannot be added to a ${teamCourse} team.`
                    });
                }
                if (activeTopicCourse && studentCourse !== activeTopicCourse) {
                    return res.status(400).json({
                        message: `Student ${student.firstName} ${student.lastName} course (${studentCourse}) does not match allotted topic course (${activeTopicCourse}).`
                    });
                }

                const studentGroup = await storage.getUserGroup(student.id);
                if (studentGroup && studentGroup.id !== groupId) {
                    return res.status(400).json({
                        message: `Student ${student.firstName} ${student.lastName} is already in another team.`
                    });
                }
            }

            if (dedupedEnrollments.length > 0 && !teamCourse) {
                return res.status(400).json({ message: "Team course must be either BCA or MCA." });
            }

            // Validate size constraints
            const totalSize = dedupedEnrollments.length;
            if (teamCourse === "BCA") {
                if (totalSize < 1 || totalSize > 5) {
                    return res.status(400).json({ message: "BCA student teams must have between 1 and 5 members." });
                }
            } else if (teamCourse === "MCA") {
                if (totalSize < 1 || totalSize > 2) {
                    return res.status(400).json({ message: "MCA student teams must have 1 or 2 members." });
                }
            }

            await storage.updateStudentGroupMembers(groupId, dedupedEnrollments);

            // Send notifications to Admin, Coordinator, and the Supervisor
            const admins = await storage.getUsersByRole(UserRole.ADMIN);
            const coordinators = await storage.getUsersByRole(UserRole.COORDINATOR);
            
            const notifyUsers = [...admins, ...coordinators];
            if (group.supervisorId) {
                const supervisorUser = await storage.getUser(group.supervisorId);
                if (supervisorUser) notifyUsers.push(supervisorUser);
            }

            // Deduplicate users in case someone has multiple roles or to avoid duplicate notifications
            const uniqueNotifyUsers = Array.from(new Map(notifyUsers.map(user => [user.id, user])).values());

            for (const user of uniqueNotifyUsers) {
                // Don't notify the person who made the change
                if (user.id === req.user.id) continue;

                await storage.createNotification({
                    userId: user.id,
                    title: "Team Members Updated",
                    message: `The members for Project Team "${group.name}" have been updated by ${req.user.firstName} ${req.user.lastName}.`
                });
            }

            res.json({ message: "Team members updated successfully." });
        } catch (error) {
            console.error("Error updating team members:", error);
            res.status(500).json({ message: "Failed to update team members" });
        }
    });

    // Accept group invite
    router.post("/api/groups/invite/:groupId/accept", requireRole([UserRole.STUDENT]), async (req: Request, res: Response) => {
        if (!isAuthenticatedRequest(req)) {
            return res.status(401).json({ message: "Unauthorized" });
        }
        const groupId = parsePositiveIntParam(req.params.groupId);
        if (!groupId) return res.status(400).json({ message: "Invalid group ID" });
        const success = await storage.acceptGroupInvite(req.user.id, groupId);
        if (success) {
            res.sendStatus(200);
        } else {
            res.status(400).json({ message: "Failed to accept invite" });
        }
    });

    // Reject group invite
    router.post("/api/groups/invite/:groupId/reject", requireRole([UserRole.STUDENT]), async (req: Request, res: Response) => {
        if (!isAuthenticatedRequest(req)) {
            return res.status(401).json({ message: "Unauthorized" });
        }
        const groupId = parsePositiveIntParam(req.params.groupId);
        if (!groupId) return res.status(400).json({ message: "Invalid group ID" });
        const success = await storage.rejectGroupInvite(req.user.id, groupId);
        if (success) {
            res.sendStatus(200);
        } else {
            res.status(400).json({ message: "Failed to reject invite" });
        }
    });

    // Get current user's group
    router.get("/api/student-groups/my-group", requireRole([UserRole.STUDENT]), async (req: Request, res: Response) => {
        if (!isAuthenticatedRequest(req)) {
            return res.status(401).json({ message: "Unauthorized" });
        }

        try {
            const membership = await storage.getUserGroupMembership(req.user.id);
            if (!membership) {
                return res.status(404).json({ message: "You are not in a group" });
            }

            const { group, status } = membership;

            // Get group members and supervisor details
            const members = await storage.getStudentGroupMembers(group.id);
            let supervisor = group.supervisorId ? await storage.getUser(group.supervisorId) : null;

            // Fallback resolution: If group.supervisorId is null, check if any member has an assigned project
            if (!supervisor) {
                for (const member of members) {
                    const memberProjects = await storage.getStudentProjects(member.id);
                    if (memberProjects.length > 0 && memberProjects[0].topicId) {
                        const topic = await storage.getProjectTopic(memberProjects[0].topicId);
                        if (topic && topic.submittedById) {
                            supervisor = await storage.getUser(topic.submittedById);
                            // Self-heal the database record
                            await storage.updateStudentGroupSupervisor(group.id, topic.submittedById);
                            break;
                        }
                    }
                }
            }

            // Return the complete group data with members and supervisor
            res.json({
                ...group,
                supervisorId: supervisor ? supervisor.id : group.supervisorId,
                myStatus: status,
                members: members.map(member => ({
                    id: member.id,
                    firstName: member.firstName,
                    lastName: member.lastName,
                    email: member.email,
                    enrollmentNumber: member.enrollmentNumber,
                    mobile: member.mobile,
                    githubUsername: member.githubUsername,
                    githubProfileUrl: member.githubProfileUrl,
                    githubRepoUrl: member.githubRepoUrl,
                    role: member.role
                })),
                supervisor: supervisor ? {
                    id: supervisor.id,
                    prefix: supervisor.prefix || "",
                    firstName: supervisor.firstName,
                    lastName: supervisor.lastName,
                    email: supervisor.email,
                    department: supervisor.department,
                    designation: (supervisor as any).designation,
                    role: supervisor.role
                } : null
            });
        } catch (error) {
            console.error("Error fetching group:", error);
            res.status(500).json({ message: "Failed to fetch group" });
        }
    });

    // Leave a group - students and supervisors are not permitted to leave or modify teams
    router.post("/api/student-groups/:groupId/leave", async (req: Request, res: Response) => {
        return res.status(403).json({
            message: "Students and supervisors are not permitted to leave or modify project teams. Only Administrators and Coordinators can modify team memberships."
        });
    });

    // Get all student groups (for coordinators and admins)
    router.get("/api/student-groups", requireRole([UserRole.COORDINATOR, UserRole.ADMIN]), async (req: Request, res: Response) => {
        try {
            let groups = await storage.getAllStudentGroups();
            const courseFilter = req.query.course as string | undefined;

            if (courseFilter) {
                const normalizedFilter = courseFilter.trim().toUpperCase();
                groups = groups.filter(group => {
                    // 1. Check direct course assigned to the group record
                    if (group.course && group.course.trim().toUpperCase() === normalizedFilter) {
                        return true;
                    }
                    // 2. Check if any member belongs to the filtered course
                    if (group.members && group.members.length > 0) {
                        return group.members.some((m: any) => m.course && m.course.trim().toUpperCase() === normalizedFilter);
                    }
                    return false;
                });
            }

            res.json(groups);
        } catch (error) {
            console.error("Error fetching all student groups:", error);
            res.status(500).json({ message: "Failed to fetch student groups" });
        }
    });

    // Change supervisor allotment for a group (coordinators and admins only)
    // Change supervisor allotment for a group (coordinators and admins only)
    router.patch("/api/student-groups/:groupId/supervisor", requireRole([UserRole.COORDINATOR, UserRole.ADMIN]), async (req: Request, res: Response) => {
        if (!isAuthenticatedRequest(req)) {
            return res.status(401).json({ message: "Unauthorized" });
        }

        try {
            const groupId = parsePositiveIntParam(req.params.groupId);
            if (!groupId) return res.status(400).json({ message: "Invalid group ID" });
            const { supervisorId } = req.body;

            // Validate the group exists
            const group = await storage.getGroup(groupId);
            if (!group) {
                return res.status(404).json({ message: "Group not found" });
            }

            // Unassign supervisor if null, 0, or "none"
            if (supervisorId === null || supervisorId === 0 || supervisorId === "none" || supervisorId === "") {
                const previousSupervisorId = group.supervisorId;
                const updatedGroup = await storage.updateStudentGroup(groupId, { supervisorId: null });
                if (previousSupervisorId) {
                    await storage.createNotification({
                        userId: previousSupervisorId,
                        title: "Supervisor Unassigned",
                        message: `You have been unassigned as the supervisor for group "${group.name}".`,
                    });
                }
                return res.json(updatedGroup);
            }

            const targetSupervisorId = typeof supervisorId === "string" ? parseInt(supervisorId) : supervisorId;
            if (!targetSupervisorId || typeof targetSupervisorId !== "number" || isNaN(targetSupervisorId)) {
                return res.status(400).json({ message: "A valid supervisorId is required" });
            }

            // Validate the target user is a supervisor
            const supervisor = await storage.getUser(targetSupervisorId);
            if (!supervisor || supervisor.role !== UserRole.SUPERVISOR) {
                return res.status(400).json({ message: "The selected user is not a valid supervisor" });
            }

            const { resolution } = req.body;

            // Check if the group has an active project topic allotted
            const members = await storage.getStudentGroupMembers(groupId);
            let activeTopic: any = null;
            if (members.length > 0) {
                for (const m of members) {
                    const sp = await storage.getStudentProjects(m.id);
                    if (sp.length > 0 && sp[0].topicId) {
                        const top = await storage.getProjectTopic(sp[0].topicId);
                        if (top) {
                            activeTopic = top;
                            break;
                        }
                    }
                }
            }

            // If group has an allotted project topic submitted by a different supervisor
            if (activeTopic && activeTopic.submittedById && activeTopic.submittedById !== targetSupervisorId) {
                // If resolution was provided ("copy" or "migrate"), execute conflict resolution
                if (resolution === "copy" || resolution === "migrate") {
                    const result = await storage.resolveSupervisorConflict(groupId, resolution, {
                        adminUser: req.user ? {
                            id: req.user.id,
                            firstName: req.user.firstName,
                            lastName: req.user.lastName,
                        } : undefined,
                        newSupervisorId: targetSupervisorId,
                    });
                    return res.json(result.group);
                }

                // If resolution was NOT provided, return 409 Conflict with details
                const oldSupervisor = await storage.getUser(activeTopic.submittedById);
                return res.status(409).json({
                    conflict: true,
                    code: "SUPERVISOR_CONFLICT",
                    message: `Supervisor conflict detected: Project "${activeTopic.topicCode || ''} - ${activeTopic.title}" was originally proposed by ${oldSupervisor ? `${oldSupervisor.firstName} ${oldSupervisor.lastName}` : 'another supervisor'}, but you are assigning ${supervisor.firstName} ${supervisor.lastName}. Please choose Option 1 (Copy Project) or Option 2 (Migrate Project) to proceed.`,
                    details: {
                        groupId: group.id,
                        groupName: group.name,
                        projectTeamId: group.projectTeamId,
                        course: group.course,
                        topicId: activeTopic.id,
                        topicCode: activeTopic.topicCode,
                        topicTitle: activeTopic.title,
                        oldSupervisor: oldSupervisor ? {
                            id: oldSupervisor.id,
                            name: `${oldSupervisor.prefix ? `${oldSupervisor.prefix} ` : ""}${oldSupervisor.firstName} ${oldSupervisor.lastName}`.trim(),
                            prefix: oldSupervisor.prefix,
                            empId: oldSupervisor.empId,
                            email: oldSupervisor.email,
                            department: oldSupervisor.department,
                            designation: oldSupervisor.designation,
                        } : null,
                        newSupervisor: {
                            id: supervisor.id,
                            name: `${supervisor.prefix ? `${supervisor.prefix} ` : ""}${supervisor.firstName} ${supervisor.lastName}`.trim(),
                            prefix: supervisor.prefix,
                            empId: supervisor.empId,
                            email: supervisor.email,
                            department: supervisor.department,
                            designation: supervisor.designation,
                        },
                    }
                });
            }

            const previousSupervisorId = group.supervisorId;

            // Update the group
            const updatedGroup = await storage.updateStudentGroupSupervisor(groupId, targetSupervisorId);

            // Notify the newly assigned supervisor
            await storage.createNotification({
                userId: targetSupervisorId,
                title: "Supervisor Assignment",
                message: `You have been assigned as the supervisor for group "${group.name}" by ${req.user.firstName} ${req.user.lastName}.`,
            });

            // Notify the previous supervisor if there was one and it changed
            if (previousSupervisorId && previousSupervisorId !== targetSupervisorId) {
                await storage.createNotification({
                    userId: previousSupervisorId,
                    title: "Supervisor Reassignment",
                    message: `You have been unassigned from group "${group.name}". A new supervisor has been assigned.`,
                });
            }

            res.json(updatedGroup);
        } catch (error) {
            console.error("Error updating supervisor allotment:", error);
            res.status(500).json({ message: "Failed to update supervisor allotment" });
        }
    });

    // Change project topic for a group (coordinators and admins only)
    router.patch("/api/student-groups/:groupId/topic", requireRole([UserRole.COORDINATOR, UserRole.ADMIN]), async (req: Request, res: Response) => {
        if (!isAuthenticatedRequest(req)) {
            return res.status(401).json({ message: "Unauthorized" });
        }

        try {
            const groupId = parsePositiveIntParam(req.params.groupId);
            if (!groupId) return res.status(400).json({ message: "Invalid team ID" });

            const parsed = updateGroupTopicSchema.safeParse(req.body);
            if (!parsed.success) {
                return res.status(400).json({
                    message: parsed.error.errors[0]?.message || "Invalid topic assignment payload",
                    errors: parsed.error.errors,
                });
            }

            const { topicId: parsedTopicId, updateSupervisor } = parsed.data;

            const group = await storage.getGroup(groupId);
            if (!group) return res.status(404).json({ message: "Project team not found" });

            const topic = await storage.getProjectTopic(parsedTopicId);
            if (!topic) return res.status(404).json({ message: "Project topic not found" });

            // Enforce group.course === student.course === topic.course
            const groupCourse = normalizeCourse(group.course);
            const topicCourse = normalizeCourse(topic.course);
            if (!topicCourse) {
                return res.status(400).json({ message: "Selected topic does not have a valid course (BCA or MCA)." });
            }
            if (groupCourse && groupCourse !== topicCourse) {
                return res.status(400).json({
                    message: `Topic course (${topicCourse}) does not match team course (${groupCourse}).`
                });
            }

            const members = await storage.getStudentGroupMembers(groupId);
            for (const member of members) {
                const memberCourse = normalizeCourse(member.course);
                if (memberCourse && memberCourse !== topicCourse) {
                    return res.status(400).json({
                        message: `Team member ${member.firstName} ${member.lastName} course (${memberCourse}) does not match topic course (${topicCourse}).`
                    });
                }
            }

            const result = await storage.updateStudentGroupTopic(groupId, parsedTopicId, {
                updateSupervisor: updateSupervisor !== false,
                adminUser: req.user ? {
                    id: req.user.id,
                    firstName: req.user.firstName,
                    lastName: req.user.lastName
                } : undefined
            });

            res.json({
                message: `Project topic updated successfully to "${result.topic.title}". ${result.affectedStudentsCount} student(s) notified.`,
                ...result,
                topic: sanitizeTopic(result.topic),
            });
        } catch (error: any) {
            console.error("Error updating group topic:", error);
            res.status(500).json({ message: "Failed to update project topic" });
        }
    });

    // Unassign project topic from a group (coordinators and admins only)
    router.delete("/api/student-groups/:groupId/topic", requireRole([UserRole.COORDINATOR, UserRole.ADMIN]), async (req: Request, res: Response) => {
        if (!isAuthenticatedRequest(req)) {
            return res.status(401).json({ message: "Unauthorized" });
        }

        try {
            const groupId = parsePositiveIntParam(req.params.groupId);
            if (!groupId) {
                return res.status(400).json({ message: "Invalid team ID" });
            }

            await storage.unassignStudentGroupTopic(groupId);
            res.json({ success: true, message: "Project topic unassigned successfully." });
        } catch (error: any) {
            console.error("Error unassigning group topic:", error);
            res.status(500).json({ message: "Failed to unassign project topic" });
        }
    });

    // Update team basic details (Admin and Coordinator only)
    router.patch("/api/student-groups/:groupId", requireRole([UserRole.COORDINATOR, UserRole.ADMIN]), async (req: Request, res: Response) => {
        if (!isAuthenticatedRequest(req)) {
            return res.status(401).json({ message: "Unauthorized" });
        }

        try {
            const groupId = parsePositiveIntParam(req.params.groupId);
            if (!groupId) return res.status(400).json({ message: "Invalid team ID" });

            const parsed = updateGroupSchema.safeParse(req.body);
            if (!parsed.success) {
                return res.status(400).json({
                    message: parsed.error.errors[0]?.message || "Invalid team details",
                    errors: parsed.error.errors,
                });
            }

            const { name, description, course } = parsed.data;

            const group = await storage.getGroup(groupId);
            if (!group) return res.status(404).json({ message: "Team not found" });

            if (course !== undefined) {
                const members = await storage.getStudentGroupMembers(groupId);
                for (const member of members) {
                    const memberCourse = normalizeCourse(member.course);
                    if (memberCourse && memberCourse !== course) {
                        return res.status(400).json({
                            message: `Cannot change team course to ${course}: member ${member.firstName} ${member.lastName} is enrolled in ${memberCourse}.`
                        });
                    }
                }
                const activeTopic = await getGroupActiveTopic(storage, groupId);
                const activeTopicCourse = activeTopic ? normalizeCourse(activeTopic.course) : null;
                if (activeTopicCourse && activeTopicCourse !== course) {
                    return res.status(400).json({
                        message: `Cannot change team course to ${course}: allotted topic belongs to ${activeTopicCourse}.`
                    });
                }
            }

            const updatePayload: { name?: string; description?: string; course?: string } = {};
            if (name !== undefined) updatePayload.name = name;
            if (description !== undefined) updatePayload.description = description ?? "";
            if (course !== undefined) updatePayload.course = course;

            const updated = await storage.updateStudentGroup(groupId, updatePayload);
            res.json(updated);
        } catch (error) {
            console.error("Error updating team details:", error);
            res.status(500).json({ message: "Failed to update team details" });
        }
    });

    // Delete / dissolve a team entirely while preserving student accounts (Admin and Coordinator only)
    router.delete("/api/student-groups/:groupId", requireRole([UserRole.COORDINATOR, UserRole.ADMIN]), async (req: Request, res: Response) => {
        if (!isAuthenticatedRequest(req)) {
            return res.status(401).json({ message: "Unauthorized" });
        }

        try {
            const groupId = parsePositiveIntParam(req.params.groupId);
            if (!groupId) {
                return res.status(400).json({ message: "Invalid team ID" });
            }

            const group = await storage.getGroup(groupId);
            if (!group) {
                return res.status(404).json({ message: "Team not found" });
            }

            const success = await storage.deleteStudentGroup(groupId);
            if (!success) {
                return res.status(500).json({ message: "Failed to remove team" });
            }

            res.json({
                success: true,
                message: `Team "${group.name}" has been removed. All member student accounts are intact and free to join or form a new team.`
            });
        } catch (error) {
            console.error("Error deleting team:", error);
            res.status(500).json({ message: "Failed to remove team" });
        }
    });

    // Remove a single member from a team (Admin and Coordinator only)
    router.delete("/api/student-groups/:groupId/members/:userId", requireRole([UserRole.COORDINATOR, UserRole.ADMIN]), async (req: Request, res: Response) => {
        if (!isAuthenticatedRequest(req)) {
            return res.status(401).json({ message: "Unauthorized" });
        }

        try {
            const groupId = parsePositiveIntParam(req.params.groupId);
            const userId = parsePositiveIntParam(req.params.userId);
            if (!groupId || !userId) return res.status(400).json({ message: "Invalid team or user ID" });

            const group = await storage.getGroup(groupId);
            if (!group) return res.status(404).json({ message: "Team not found" });

            const student = await storage.getUser(userId);
            if (!student) return res.status(404).json({ message: "Student not found" });

            await storage.removeStudentFromGroup(userId, groupId);

            await storage.createNotification({
                userId,
                title: "Removed from Project Team",
                message: `You have been removed from the project team "${group.name}" by ${req.user.firstName} ${req.user.lastName}.`
            });

            res.json({
                success: true,
                message: `Student ${student.firstName} ${student.lastName} has been removed from the team.`
            });
        } catch (error) {
            console.error("Error removing member:", error);
            res.status(500).json({ message: "Failed to remove team member" });
        }
    });

    // Add a single member to a team (Admin and Coordinator only)
    router.post("/api/student-groups/:groupId/members", requireRole([UserRole.COORDINATOR, UserRole.ADMIN]), async (req: Request, res: Response) => {
        if (!isAuthenticatedRequest(req)) {
            return res.status(401).json({ message: "Unauthorized" });
        }

        try {
            const groupId = parsePositiveIntParam(req.params.groupId);
            if (!groupId) return res.status(400).json({ message: "Invalid team ID" });

            const parsed = addGroupMemberSchema.safeParse(req.body);
            if (!parsed.success) {
                return res.status(400).json({
                    message: parsed.error.errors[0]?.message || "Invalid member payload",
                    errors: parsed.error.errors,
                });
            }

            const { enrollmentNumber, userId } = parsed.data;

            const group = await storage.getGroup(groupId);
            if (!group) return res.status(404).json({ message: "Team not found" });

            let student: any;
            if (userId !== undefined) {
                student = await storage.getUser(userId);
            } else if (enrollmentNumber !== undefined) {
                student = await storage.getUserByEnrollmentNumber(enrollmentNumber);
            }

            if (!student || student.role !== UserRole.STUDENT) {
                return res.status(400).json({ message: "Invalid student or enrollment number" });
            }

            // Check if student already in another team
            const existingGroup = await storage.getUserGroup(student.id);
            if (existingGroup) {
                return res.status(400).json({ message: `Student ${student.firstName} ${student.lastName} is already in team "${existingGroup.name}".` });
            }

            // Check course consistency (group.course === student.course === topic.course)
            const groupCourse = normalizeCourse(group.course);
            const studentCourse = normalizeCourse(student.course);
            if (!studentCourse) {
                return res.status(400).json({ message: "Student does not have a valid course (BCA or MCA) assigned." });
            }
            if (!groupCourse) {
                return res.status(400).json({ message: "Team does not have a valid course (BCA or MCA) assigned." });
            }
            if (studentCourse !== groupCourse) {
                return res.status(400).json({ message: `Student course (${studentCourse}) does not match team course (${groupCourse}).` });
            }
            const activeTopic = await getGroupActiveTopic(storage, groupId);
            const activeTopicCourse = activeTopic ? normalizeCourse(activeTopic.course) : null;
            if (activeTopicCourse && studentCourse !== activeTopicCourse) {
                return res.status(400).json({ message: `Student course (${studentCourse}) does not match allotted topic course (${activeTopicCourse}).` });
            }

            // Check max size
            const members = await storage.getStudentGroupMembers(groupId);
            const maxLimit = groupCourse === "MCA" ? 2 : 5;
            if (members.length >= maxLimit) {
                return res.status(400).json({ message: `Team is already at maximum capacity (${maxLimit} members).` });
            }

            await storage.addStudentToGroup(student.id, groupId);

            await storage.createNotification({
                userId: student.id,
                title: "Added to Project Team",
                message: `You have been added to the project team "${group.name}".`
            });

            res.json({
                success: true,
                message: `Student ${student.firstName} ${student.lastName} has been added to "${group.name}".`
            });
        } catch (error) {
            console.error("Error adding member:", error);
            res.status(500).json({ message: "Failed to add team member" });
        }
    });
}
