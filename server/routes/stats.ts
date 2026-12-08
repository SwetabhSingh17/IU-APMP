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
                users = users.filter(u => u.role !== UserRole.STUDENT || (u as any).course === courseFilter);
            }

            const departmentStats = await storage.getDepartmentStats(courseFilter);

            const students = users.filter(u => u.role === UserRole.STUDENT);
            const totalStudents = students.length;
            const totalProjects = projects.length;
            const allottedTopicIds = new Set(projects.map(p => p.topicId));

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

            const currentUser = req.user as any;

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

            if (currentUser.role === UserRole.STUDENT) {
                const studentProject = projects.find(p => p.student.id === currentUser.id) || null;
                const membership = await storage.getUserGroupMembership(currentUser.id);
                const [acceptedMembers, assessments, milestones] = await Promise.all([
                    membership?.status === 'accepted'
                        ? storage.getAcceptedGroupMembers(membership.group.id)
                        : Promise.resolve([]),
                    studentProject ? storage.getProjectAssessments(studentProject.id) : Promise.resolve([]),
                    studentProject ? storage.getProjectMilestones(studentProject.id) : Promise.resolve([]),
                ]);

                const studentCourse = ((currentUser.course as string | undefined) || '').toUpperCase();
                const availableCourseTopics = topics.filter(t =>
                    t.status === 'approved' &&
                    (!studentCourse || ((t as any).course || '').toUpperCase() === studentCourse) &&
                    !allottedTopicIds.has(t.id)
                ).length;

                const latestAssessment = assessments.length > 0
                    ? [...assessments].sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())[0]
                    : null;

                return res.json({
                    ...baseStats,
                    studentStats: {
                        hasProject: Boolean(studentProject),
                        progress: studentProject?.progress ?? 0,
                        projectStatus: studentProject?.status ?? null,
                        latestScore: latestAssessment?.score ?? studentProject?.score ?? null,
                        latestFeedback: latestAssessment?.feedback ?? studentProject?.feedback ?? null,
                        assessmentsCount: assessments.length,
                        milestonesTotal: milestones.length,
                        milestonesCompleted: milestones.filter(m => m.status === 'completed' || Boolean(m.completedAt)).length,
                        availableCourseTopics,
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

            res.json(baseStats);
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
            const currentUser = req.user as any;
            const requestedCourse = req.query.course as string | undefined;
            let activities;

            if (currentUser.role === UserRole.SUPERVISOR) {
                const supervisedIds = Array.from(await storage.getSupervisedStudentIds(currentUser.id));
                activities = await storage.getRecentActivities(requestedCourse, 10, {
                    userId: currentUser.id,
                    role: currentUser.role,
                    supervisedStudentIds: supervisedIds,
                });
            } else if (currentUser.role === UserRole.STUDENT) {
                const studentCourse = currentUser.course || requestedCourse;
                activities = await storage.getRecentActivities(studentCourse, 10, {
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
