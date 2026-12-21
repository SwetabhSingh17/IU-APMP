import { Router, Request, Response } from "express";
import { DBStorage } from "../db-storage";
import { UserRole } from "@shared/schema";
import { requireRole } from "../auth";
import { isAuthenticatedRequest } from "./utils";

type CachedBaseStats = {
    expiresAt: number;
    baseStats: {
        totalProjects: number;
        approvedTopics: number;
        pendingTopics: number;
        unassignedStudents: number;
        averageProgress: number;
        departmentStats: Record<string, { progress: number; studentCount: number; projectCount: number }>;
        projectPhases: {
            topicSelection: number;
            research: number;
            implementation: number;
            testing: number;
        };
    };
    availableCourseTopics: number;
};

const BASE_STATS_CACHE_TTL_MS = 10_000;
const baseStatsCache = new Map<string, CachedBaseStats>();

function computeBaseStats(
    projects: any[],
    topics: any[],
    students: any[],
    departmentStats: Record<string, { progress: number; studentCount: number; projectCount: number }>,
    courseFilter?: string
) {
    const totalStudents = students.length;
    const totalProjects = projects.length;
    const allottedTopicIds = new Set(projects.map(p => p.topicId));
    const availableCourseTopics = topics.filter(t =>
        t.status === 'approved' &&
        (!courseFilter || ((t as any).course || '').trim().toUpperCase() === courseFilter) &&
        !allottedTopicIds.has(t.id)
    ).length;

    const baseStats = {
        totalProjects,
        approvedTopics: topics.filter(t => t.status === 'approved').length,
        pendingTopics: topics.filter(t => t.status === 'pending').length,
        unassignedStudents: students.filter(u =>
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

    return { baseStats, allottedTopicIds, availableCourseTopics };
}

function getCourseFilter(raw: unknown): string | undefined | null {
    if (raw === undefined || raw === null || raw === "") return undefined;
    if (typeof raw !== "string") return null;
    const normalized = raw.trim().toUpperCase();
    if (normalized === "") return undefined;
    if (normalized === "BCA" || normalized === "MCA") return normalized;
    return null;
}

export function registerStatsRoutes(router: Router, storage: DBStorage) {
    // Get statistics for dashboard
    router.get("/api/stats", async (req: Request, res: Response) => {
        if (!isAuthenticatedRequest(req)) {
            return res.status(401).json({ message: "Unauthorized" });
        }

        try {
            const currentUser = req.user as any;
            const isStudent = currentUser.role === UserRole.STUDENT;

            let courseFilter: string | undefined;
            if (isStudent) {
                const rawStudentCourse = typeof currentUser.course === "string" ? currentUser.course.trim().toUpperCase() : "";
                if (rawStudentCourse !== "BCA" && rawStudentCourse !== "MCA") {
                    const emptyBaseStats = {
                        totalProjects: 0,
                        approvedTopics: 0,
                        pendingTopics: 0,
                        unassignedStudents: 0,
                        averageProgress: 0,
                        departmentStats: {},
                        projectPhases: { topicSelection: 0, research: 0, implementation: 0, testing: 0 }
                    };
                    const studentProjects = await storage.getStudentProjects(currentUser.id);
                    const studentProject = studentProjects[0] || null;
                    const membership = await storage.getUserGroupMembership(currentUser.id);
                    const [acceptedMembers, assessments, milestones] = await Promise.all([
                        membership?.status === 'accepted'
                            ? storage.getAcceptedGroupMembers(membership.group.id)
                            : Promise.resolve([]),
                        studentProject ? storage.getProjectAssessments(studentProject.id) : Promise.resolve([]),
                        studentProject ? storage.getProjectMilestones(studentProject.id) : Promise.resolve([]),
                    ]);
                    const latestAssessment = assessments.length > 0
                        ? [...assessments].sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())[0]
                        : null;
                    return res.json({
                        ...emptyBaseStats,
                        studentStats: {
                            hasProject: Boolean(studentProject),
                            progress: studentProject?.progress ?? 0,
                            projectStatus: studentProject?.status ?? null,
                            latestScore: latestAssessment?.score ?? null,
                            latestFeedback: latestAssessment?.feedback ?? null,
                            assessmentsCount: assessments.length,
                            milestonesTotal: milestones.length,
                            milestonesCompleted: milestones.filter(m => m.status === 'completed' || Boolean(m.completedAt)).length,
                            availableCourseTopics: 0,
                            githubConfigured: Boolean(currentUser.githubUsername || currentUser.githubProfileUrl),
                            team: membership ? {
                                id: membership.group.id,
                                name: membership.group.name,
                                projectTeamId: membership.group.projectTeamId || null,
                                membershipStatus: membership.status,
                                maxSize: membership.group.maxSize,
                                memberCount: acceptedMembers.length,
                                members: acceptedMembers.map(m => ({
                                    id: m.id,
                                    firstName: m.firstName,
                                    lastName: m.lastName,
                                    enrollmentNumber: m.enrollmentNumber || null,
                                    githubUsername: m.githubUsername || null,
                                    githubProfileUrl: m.githubProfileUrl || null,
                                    githubRepoUrl: m.githubRepoUrl || null,
                                })),
                            } : null,
                        },
                    });
                }
                courseFilter = rawStudentCourse;
            } else {
                const parsedCourse = getCourseFilter(req.query.course);
                if (parsedCourse === null) {
                    return res.status(400).json({ message: "Course must be either BCA or MCA" });
                }
                courseFilter = parsedCourse;
            }

            const cacheKey = courseFilter || "ALL";

            if (isStudent) {
                // Use short-TTL aggregate cache so student dashboard polls avoid repeated full-table loads
                const now = Date.now();
                let cached = baseStatsCache.get(cacheKey);
                if (!cached || cached.expiresAt <= now) {
                    const [rawProjects, rawTopics, rawUsers, departmentStats] = await Promise.all([
                        storage.getAllProjects(courseFilter),
                        storage.getAllTopics(),
                        storage.getAllUsers(courseFilter),
                        storage.getDepartmentStats(courseFilter),
                    ]);
                    const filteredTopics = courseFilter
                        ? rawTopics.filter(t => ((t as any).course || '').trim().toUpperCase() === courseFilter)
                        : rawTopics;
                    const students = rawUsers.filter(u => u.role === UserRole.STUDENT);
                    const computed = computeBaseStats(rawProjects, filteredTopics, students, departmentStats, courseFilter);
                    cached = {
                        expiresAt: now + BASE_STATS_CACHE_TTL_MS,
                        baseStats: computed.baseStats,
                        availableCourseTopics: computed.availableCourseTopics,
                    };
                    baseStatsCache.set(cacheKey, cached);
                }

                const [studentProjects, membership] = await Promise.all([
                    storage.getStudentProjects(currentUser.id),
                    storage.getUserGroupMembership(currentUser.id),
                ]);
                const studentProject = studentProjects[0] || null;
                const [acceptedMembers, assessments, milestones] = await Promise.all([
                    membership?.status === 'accepted'
                        ? storage.getAcceptedGroupMembers(membership.group.id)
                        : Promise.resolve([]),
                    studentProject ? storage.getProjectAssessments(studentProject.id) : Promise.resolve([]),
                    studentProject ? storage.getProjectMilestones(studentProject.id) : Promise.resolve([]),
                ]);

                const latestAssessment = assessments.length > 0
                    ? [...assessments].sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())[0]
                    : null;

                return res.json({
                    ...cached.baseStats,
                    studentStats: {
                        hasProject: Boolean(studentProject),
                        progress: studentProject?.progress ?? 0,
                        projectStatus: studentProject?.status ?? null,
                        latestScore: latestAssessment?.score ?? null,
                        latestFeedback: latestAssessment?.feedback ?? null,
                        assessmentsCount: assessments.length,
                        milestonesTotal: milestones.length,
                        milestonesCompleted: milestones.filter(m => m.status === 'completed' || Boolean(m.completedAt)).length,
                        availableCourseTopics: cached.availableCourseTopics,
                        githubConfigured: Boolean(currentUser.githubUsername || currentUser.githubProfileUrl),
                        team: membership ? {
                            id: membership.group.id,
                            name: membership.group.name,
                            projectTeamId: membership.group.projectTeamId || null,
                            membershipStatus: membership.status,
                            maxSize: membership.group.maxSize,
                            memberCount: acceptedMembers.length,
                            members: acceptedMembers.map(m => ({
                                id: m.id,
                                firstName: m.firstName,
                                lastName: m.lastName,
                                enrollmentNumber: m.enrollmentNumber || null,
                                githubUsername: m.githubUsername || null,
                                githubProfileUrl: m.githubProfileUrl || null,
                                githubRepoUrl: m.githubRepoUrl || null,
                            })),
                        } : null,
                    },
                });
            }

            const [projects, allTopics, users, departmentStats] = await Promise.all([
                storage.getAllProjects(courseFilter),
                storage.getAllTopics(),
                storage.getAllUsers(courseFilter),
                storage.getDepartmentStats(courseFilter),
            ]);

            const topics = courseFilter
                ? allTopics.filter(t => ((t as any).course || '').trim().toUpperCase() === courseFilter)
                : allTopics;
            const students = users.filter(u => u.role === UserRole.STUDENT);
            const totalStudents = students.length;
            const totalProjects = projects.length;

            const { baseStats, allottedTopicIds, availableCourseTopics } = computeBaseStats(
                projects,
                topics,
                students,
                departmentStats,
                courseFilter
            );

            // Refresh aggregate baseStats cache for subsequent student polls
            baseStatsCache.set(cacheKey, {
                expiresAt: Date.now() + BASE_STATS_CACHE_TTL_MS,
                baseStats,
                availableCourseTopics,
            });

            if (currentUser.role === UserRole.ADMIN || currentUser.role === UserRole.COORDINATOR) {
                const allGroups = await storage.getAllStudentGroups();
                const filteredGroups = courseFilter
                    ? allGroups.filter(g => (g.course || '').toUpperCase() === courseFilter.toUpperCase())
                    : allGroups;

                const supervisors = users.filter(u => u.role === UserRole.SUPERVISOR);
                const coordinators = users.filter(u => u.role === UserRole.COORDINATOR);
                const scoredProjects = projects.filter(p => p.score !== null && p.score !== undefined);
                const githubLinkedStudents = students.filter(s => Boolean(s.githubUsername || s.githubProfileUrl)).length;

                const buildCourseMetrics = (courseName: string) => {
                    const cStudents = students.filter(s => ((s as any).course || '').toUpperCase() === courseName);
                    const cProjects = projects.filter(p => ((p.student as any).course || '').toUpperCase() === courseName);
                    const cGroups = allGroups.filter(g => (g.course || '').toUpperCase() === courseName);
                    return {
                        students: cStudents.length,
                        projects: cProjects.length,
                        groups: cGroups.length,
                        avgProgress: cProjects.length > 0
                            ? Math.round(cProjects.reduce((sum, p) => sum + (p.progress || 0), 0) / cProjects.length)
                            : 0,
                        githubLinked: cStudents.filter(s => Boolean(s.githubUsername || s.githubProfileUrl)).length,
                    };
                };

                const assignedFacultyIds = new Set(
                    projects.map(p => p.supervisor?.id).filter((id): id is number => typeof id === 'number')
                );

                return res.json({
                    ...baseStats,
                    overview: {
                        totalStudents,
                        bcaStudents: students.filter(s => ((s as any).course || '').toUpperCase() === 'BCA').length,
                        mcaStudents: students.filter(s => ((s as any).course || '').toUpperCase() === 'MCA').length,
                        totalSupervisors: supervisors.length,
                        activeSupervisors: assignedFacultyIds.size,
                        totalCoordinators: coordinators.length,
                        totalTopics: topics.length,
                        availableTopics: topics.filter(t => t.status === 'approved' && !allottedTopicIds.has(t.id)).length,
                        rejectedTopics: topics.filter(t => t.status === 'rejected').length,
                        pendingSupervisorTopics: topics.filter(t => t.status === 'pending_supervisor').length,
                        totalGroups: filteredGroups.length,
                        teamsWithTopic: filteredGroups.filter(g => Boolean(g.project)).length,
                        teamsWithSupervisor: filteredGroups.filter(g => Boolean(g.supervisorId || g.supervisor)).length,
                        evaluatedProjects: scoredProjects.length,
                        pendingEvaluations: Math.max(0, totalProjects - scoredProjects.length),
                        averageScore: scoredProjects.length > 0
                            ? Math.round(scoredProjects.reduce((sum, p) => sum + (p.score || 0), 0) / scoredProjects.length)
                            : 0,
                        githubLinkedStudents,
                        githubMissingStudents: Math.max(0, totalStudents - githubLinkedStudents),
                        githubComplianceRate: totalStudents > 0 ? Math.round((githubLinkedStudents / totalStudents) * 100) : 0,
                        courseBreakdown: {
                            BCA: buildCourseMetrics('BCA'),
                            MCA: buildCourseMetrics('MCA'),
                        },
                    },
                });
            }

            if (currentUser.role === UserRole.SUPERVISOR) {
                const [supervisedIdsSet, supervisorTopicsWithTeams, mcaSuggestions, allGroups] = await Promise.all([
                    storage.getSupervisedStudentIds(currentUser.id),
                    storage.getSupervisorTopicsWithTeams(currentUser.id),
                    storage.getTopicsForSupervisorApproval(currentUser.id),
                    storage.getAllStudentGroups(),
                ]);

                const supervisedProjects = projects.filter(p => supervisedIdsSet.has(p.student.id));
                const supervisedGroups = allGroups.filter(g => g.supervisorId === currentUser.id);
                const myTopicsOnly = topics.filter(t => t.submittedById === currentUser.id);
                const scoredSupProjects = supervisedProjects.filter(p => p.score !== null && p.score !== undefined);
                const avgSupProgress = supervisedProjects.length > 0
                    ? Math.round(supervisedProjects.reduce((sum, p) => sum + (p.progress || 0), 0) / supervisedProjects.length)
                    : 0;

                const groupByMemberId = new Map<number, any>();
                for (const grp of supervisedGroups) {
                    for (const member of grp.members || []) {
                        groupByMemberId.set(member.id, grp);
                    }
                }

                const mentoredStudents = supervisedProjects
                    .map(p => {
                        const grp = groupByMemberId.get(p.student.id);
                        return {
                            projectId: p.id,
                            studentId: p.student.id,
                            firstName: p.student.firstName,
                            lastName: p.student.lastName,
                            enrollmentNumber: p.student.enrollmentNumber || null,
                            email: p.student.email,
                            course: (p.student as any).course || null,
                            groupId: grp?.id ?? null,
                            groupName: grp?.name ?? null,
                            projectTeamId: grp?.projectTeamId ?? null,
                            topicId: p.topic.id,
                            topicCode: p.topic.topicCode || null,
                            topicTitle: p.topic.title,
                            progress: p.progress || 0,
                            status: p.status,
                            score: p.score ?? null,
                            feedback: p.feedback ?? null,
                            githubUsername: p.student.githubUsername || null,
                            githubProfileUrl: p.student.githubProfileUrl || null,
                            githubRepoUrl: p.student.githubRepoUrl || null,
                        };
                    })
                    .sort((a, b) => {
                        const aPending = a.score === null ? 0 : 1;
                        const bPending = b.score === null ? 0 : 1;
                        if (aPending !== bPending) return aPending - bPending;
                        return a.progress - b.progress;
                    });

                const sortedTopics = [...supervisorTopicsWithTeams]
                    .sort((a, b) => {
                        const rank = (item: typeof a) => {
                            if (item.isPicked) return 0;
                            if (item.topic.status === 'approved') return 1;
                            if (item.topic.status === 'pending' || item.topic.status === 'pending_supervisor') return 2;
                            return 3;
                        };
                        return rank(a) - rank(b);
                    })
                    .map(item => ({
                        id: item.topic.id,
                        topicCode: item.topic.topicCode || null,
                        title: item.topic.title,
                        course: item.topic.course || null,
                        status: item.topic.status,
                        isPicked: item.isPicked,
                        groupName: item.team?.groupName ?? null,
                        projectTeamId: item.team?.projectTeamId ?? null,
                        progress: item.team?.progress ?? null,
                    }));

                const pickedCount = sortedTopics.filter(t => t.isPicked).length;
                const availableCount = sortedTopics.filter(t => !t.isPicked && t.status === 'approved').length;
                const pendingCount = sortedTopics.filter(t => !t.isPicked && (t.status === 'pending' || t.status === 'pending_supervisor')).length;
                const githubLinkedCount = mentoredStudents.filter(s => Boolean(s.githubUsername || s.githubProfileUrl)).length;

                return res.json({
                    ...baseStats,
                    averageProgress: avgSupProgress,
                    supervisorStats: {
                        supervisedStudentCount: mentoredStudents.length,
                        supervisedGroupCount: supervisedGroups.length,
                        myTopicsTotal: myTopicsOnly.length,
                        myTopicsApproved: myTopicsOnly.filter(t => t.status === 'approved').length,
                        myTopicsPending: pendingCount,
                        myTopicsPicked: pickedCount,
                        myTopicsAvailable: availableCount,
                        mcaSuggestionsPending: mcaSuggestions.length,
                        gradedProjects: scoredSupProjects.length,
                        pendingEvaluations: Math.max(0, mentoredStudents.length - scoredSupProjects.length),
                        averageProgress: avgSupProgress,
                        averageScore: scoredSupProjects.length > 0
                            ? Math.round(scoredSupProjects.reduce((sum, p) => sum + (p.score || 0), 0) / scoredSupProjects.length)
                            : 0,
                        githubLinkedCount,
                        mentoredStudents,
                        myTopics: sortedTopics,
                    },
                });
            }

            res.json(baseStats);
        } catch (error) {
            console.error('Error fetching stats:', error);
            res.status(500).json({ error: 'Failed to fetch statistics' });
        }
    });

    // Department statistics
    router.get("/api/departments/stats", requireRole([UserRole.COORDINATOR, UserRole.ADMIN]), async (req: Request, res: Response) => {
        try {
            const parsedCourse = getCourseFilter(req.query.course);
            if (parsedCourse === null) {
                return res.status(400).json({ message: "Course must be either BCA or MCA" });
            }
            const stats = await storage.getDepartmentStats(parsedCourse);
            res.json(stats);
        } catch (error) {
            console.error("Error fetching department statistics:", error);
            res.status(500).json({ message: "Failed to fetch department statistics" });
        }
    });

    // Get live recent activities
    router.get("/api/activities", async (req: Request, res: Response) => {
        if (!isAuthenticatedRequest(req)) {
            return res.status(401).json({ message: "Unauthorized" });
        }

        try {
            const currentUser = req.user as any;
            const parsedCourse = getCourseFilter(req.query.course);
            if (currentUser.role !== UserRole.STUDENT && parsedCourse === null) {
                return res.status(400).json({ message: "Course must be either BCA or MCA" });
            }
            const requestedCourse = parsedCourse ?? undefined;
            let activities;

            if (currentUser.role === UserRole.SUPERVISOR) {
                const supervisedIds = Array.from(await storage.getSupervisedStudentIds(currentUser.id));
                activities = await storage.getRecentActivities(requestedCourse, 10, {
                    userId: currentUser.id,
                    role: currentUser.role,
                    supervisedStudentIds: supervisedIds,
                });
            } else if (currentUser.role === UserRole.STUDENT) {
                const rawStudentCourse = typeof currentUser.course === "string" ? currentUser.course.trim().toUpperCase() : "";
                if (rawStudentCourse !== "BCA" && rawStudentCourse !== "MCA") {
                    return res.json([]);
                }
                activities = await storage.getRecentActivities(rawStudentCourse, 10, {
                    userId: currentUser.id,
                    role: currentUser.role,
                });
            } else {
                activities = await storage.getRecentActivities(requestedCourse, 10);
            }

            res.json(activities);
        } catch (error) {
            console.error("Error fetching recent activities:", error);
            res.status(500).json({ message: "Failed to fetch recent activities" });
        }
    });
}
