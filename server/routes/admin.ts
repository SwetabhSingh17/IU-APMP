import express, { Router, Request, Response } from "express";
import { DBStorage } from "../db-storage";
import { UserRole, IOnboardingProgress, normalizeGithubProfile } from "@shared/schema";
import { requireRole, comparePasswords, hashPassword } from "../auth";
import { isAuthenticatedRequest, parsePositiveIntParam } from "./utils";
import multer from "multer";
import path from "path";
import { generateDemoFormatExcel, parseStudentOnboardingExcel } from "../services/onboarding-parser";
import { generateSupervisorDemoFormatExcel, parseSupervisorOnboardingFile } from "../services/supervisor-onboarding-parser";
import { generateTopicDemoFormatExcel, parseTopicOnboardingFile } from "../services/topic-onboarding-parser";

const ALLOWED_UPLOAD_EXTENSIONS = new Set([".zip", ".json", ".xlsx", ".xls"]);

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 25 * 1024 * 1024 }, // 25MB limit for large workbooks
    fileFilter: (_req, file, cb) => {
        const ext = path.extname(file.originalname || "").toLowerCase();
        if (!ALLOWED_UPLOAD_EXTENSIONS.has(ext)) {
            return cb(new Error("Invalid file type. Allowed extensions: .zip, .json, .xlsx, .xls"));
        }
        cb(null, true);
    },
});

const ENROLLMENT_CONFLICT_DOMAIN_ERRORS = [
    /^New enrollment number cannot be empty$/,
    /^Student record not found$/,
    /^Only student accounts have enrollment numbers$/,
    /^Enrollment number .+ is already assigned to .+$/,
];

const SUPERVISOR_CONFLICT_DOMAIN_ERRORS = [
    /^Project team with ID \d+ not found$/,
    /^No target supervisor specified to resolve this conflict$/,
    /^The selected user is not a valid faculty supervisor$/,
    /^No accepted members found in this group$/,
    /^Project topic ID \d+ not found$/,
];

function isKnownDomainError(error: any, patterns: RegExp[]): error is Error {
    return (
        error instanceof Error &&
        typeof (error as any).code === "undefined" &&
        typeof (error as any).severity === "undefined" &&
        patterns.some((pattern) => pattern.test(error.message))
    );
}

function parseOptionalCourseFilter(raw: unknown): "BCA" | "MCA" | undefined | null {
    if (raw === undefined || raw === null || raw === "") return undefined;
    if (typeof raw !== "string") return null;
    const normalized = raw.trim().toUpperCase();
    if (!normalized) return undefined;
    if (normalized === "BCA" || normalized === "MCA") return normalized;
    return null;
}

export function registerAdminRoutes(router: Router, storage: DBStorage) {
    // User Management: returns all users when no pagination params are sent (or limit=all),
    // and returns paginated results when page/limit are provided.
    router.get("/api/users", requireRole([UserRole.ADMIN, UserRole.COORDINATOR]), async (req: Request, res: Response) => {
        try {
            const course = parseOptionalCourseFilter(req.query.course);
            if (course === null) {
                return res.status(400).json({ message: "Course must be either BCA or MCA" });
            }
            const pageParam = req.query.page as string | undefined;
            const limitParam = req.query.limit as string | undefined;

            if (pageParam || (limitParam && limitParam !== "all")) {
                const rawPage = Number.parseInt(pageParam || "1", 10);
                const page = Number.isFinite(rawPage) && rawPage >= 1 ? rawPage : 1;
                const rawLimit = Number.parseInt(limitParam || "50", 10);
                const limit = Number.isFinite(rawLimit) && rawLimit >= 1 ? Math.min(rawLimit, 100) : 50;
                const paginatedUsers = await storage.getPaginatedUsers(page, limit, course);
                const data = paginatedUsers.data.map(({ password, ...user }) => user);
                return res.json({ ...paginatedUsers, data });
            }

            // If no pagination requested or limit=all, return all users for this course (or all courses)
            const users = await storage.getAllUsers(course);
            const data = users.map(({ password, ...user }) => user);
            return res.json({
                data,
                total: data.length,
                page: 1,
                limit: data.length,
                totalPages: 1
            });
        } catch (error) {
            console.error("Failed to fetch users:", error);
            res.status(500).json({ message: "Failed to fetch users" });
        }
    });

    // Supervisor Management Summary (Admin and Coordinator)
    router.get("/api/admin/supervisors-summary", requireRole([UserRole.ADMIN, UserRole.COORDINATOR]), async (req: Request, res: Response) => {
        try {
            const course = parseOptionalCourseFilter(req.query.course);
            if (course === null) {
                return res.status(400).json({ message: "Course must be either BCA or MCA" });
            }
            const summary = await storage.getSupervisorsSummary(course);
            res.json(summary);
        } catch (error) {
            console.error("Error fetching supervisors summary:", error);
            res.status(500).json({ message: "Failed to fetch supervisors summary" });
        }
    });

    // Export Database Data (Supports full A-Z ZIP archive or consolidated JSON)
    router.post("/api/admin/export", requireRole([UserRole.ADMIN]), async (req: Request, res: Response) => {
        try {
            const format = (req.query.format as string || req.body?.format as string || 'zip').toLowerCase();

            if (format === 'json') {
                const data = await storage.exportData();
                res.setHeader('Content-Type', 'application/json');
                res.setHeader('Content-Disposition', `attachment; filename="IU-APMP-Backup-${new Date().toISOString().split('T')[0]}.json"`);
                return res.json(data);
            }

            const packageResult = await storage.createFullBackupPackage();
            res.setHeader('Content-Type', 'application/zip');
            res.setHeader('Content-Disposition', `attachment; filename="${packageResult.filename}"`);
            res.setHeader('Content-Length', packageResult.buffer.length.toString());
            res.send(packageResult.buffer);
        } catch (error) {
            console.error("Export failed:", error);
            res.status(500).json({ message: "Failed to export data" });
        }
    });

    // Reset Database
    router.post("/api/admin/reset", requireRole([UserRole.ADMIN]), async (req: Request, res: Response) => {
        if (!isAuthenticatedRequest(req)) {
            return res.status(401).json({ message: "Unauthorized" });
        }

        // The UI requires typing the admin password — actually enforce it here,
        // so a hijacked session cannot wipe the database without credentials.
        const { password } = req.body as { password?: string };
        if (!password) {
            return res.status(400).json({ message: "Password confirmation is required" });
        }
        try {
            const admin = await storage.getUser(req.user.id);
            if (!admin || !(await comparePasswords(password, admin.password))) {
                return res.status(401).json({ message: "Incorrect admin password" });
            }
        } catch (error) {
            console.error("Reset verification failed:", error);
            return res.status(500).json({ message: "Failed to verify admin password" });
        }

        try {
            const success = await storage.resetDatabase();

            if (success) {
                // Log out and fully destroy the session (its row was truncated),
                // clearing the cookie so no stale connect.sid lingers.
                req.logout((err) => {
                    if (err) console.error("Logout after reset failed:", err);
                    req.session.destroy(() => {
                        res.clearCookie("connect.sid");
                        res.json({ message: "Database reset successfully. Please log in with default credentials." });
                    });
                });
            } else {
                res.status(500).json({ message: "Failed to reset database" });
            }
        } catch (error) {
            console.error("Reset failed:", error);
            res.status(500).json({ message: "An error occurred while resetting database" });
        }
    });

    // Import/Restore Database (Supports SSE streaming, JSON body, and multipart upload for ZIP or JSON)
    router.post(
        "/api/admin/import",
        requireRole([UserRole.ADMIN]),
        express.json({ limit: "25mb" }),
        upload.single("file"),
        async (req: Request, res: Response) => {
        if (!isAuthenticatedRequest(req)) {
            return res.status(401).json({ message: "Unauthorized" });
        }

        // Enforce admin password re-verification matching /api/admin/reset
        const { password } = req.body as { password?: string };
        if (!password) {
            return res.status(400).json({ message: "Password confirmation is required" });
        }
        try {
            const admin = await storage.getUser(req.user.id);
            if (!admin || !(await comparePasswords(password, admin.password))) {
                return res.status(401).json({ message: "Incorrect admin password" });
            }
        } catch (error) {
            console.error("Import verification failed:", error);
            return res.status(500).json({ message: "Failed to verify admin password" });
        }

        const isStream = req.query.stream === "true" || req.headers.accept?.includes("text/event-stream");

        if (isStream) {
            res.setHeader("Content-Type", "text/event-stream");
            res.setHeader("Cache-Control", "no-cache, no-transform");
            res.setHeader("Connection", "keep-alive");
            res.flushHeaders?.();
        }

        const sendProgress = (update: { stage: string; percent: number; message: string; detail?: string }) => {
            if (isStream) {
                res.write(`data: ${JSON.stringify(update)}\n\n`);
            }
        };

        try {
            sendProgress({
                stage: "upload",
                percent: 5,
                message: "Backup payload received. Preparing restoration...",
                detail: req.file ? `${req.file.originalname} (${(req.file.size / 1024).toFixed(1)} KB)` : "JSON payload"
            });

            let payload: any;
            if (req.file) {
                payload = req.file.buffer;
            } else {
                payload = req.body;
            }

            if (!payload || (typeof payload !== "object" && !Buffer.isBuffer(payload))) {
                throw new Error("Invalid import data or file payload");
            }

            await storage.importData(payload, {
                preserveSessions: true,
                onProgress: sendProgress
            });

            if (isStream) {
                res.write(`data: ${JSON.stringify({
                    stage: "complete",
                    percent: 100,
                    message: "Database restored and synchronized successfully.",
                    success: true
                })}\n\n`);
                return res.end();
            } else {
                return res.json({ message: "Database restored and synchronized successfully." });
            }
        } catch (error: any) {
            console.error("Import failed:", error);
            const errorMessage = "Failed to import database";
            if (isStream) {
                res.write(`data: ${JSON.stringify({
                    error: true,
                    stage: "error",
                    message: errorMessage
                })}\n\n`);
                return res.end();
            } else {
                return res.status(500).json({ message: errorMessage });
            }
        }
    });

    // Generate Excel Report (Supports both official 8-sheet XLSX and legacy JSON format)
    router.post("/api/admin/export-excel", requireRole([UserRole.ADMIN, UserRole.COORDINATOR]), async (req: Request, res: Response) => {
        if (!isAuthenticatedRequest(req)) {
            return res.status(401).json({ message: "Unauthorized" });
        }

        try {
            const wantsBinary = req.query.multiSheet === 'true' ||
                req.body?.multiSheet === true ||
                req.query.format === 'xlsx' ||
                req.headers['accept']?.includes('application/vnd');

            if (wantsBinary) {
                const buffer = await storage.generateUniversityExcelReport();
                const safeDate = new Date().toISOString().replace(/[:.]/g, "-").replace("T", "_");
                const filename = `IU-APMP_University_Report_${safeDate}.xlsx`;

                res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
                res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
                res.setHeader('Content-Length', buffer.length.toString());
                return res.send(buffer);
            }

            // Default / JSON response for legacy client consumers
            const reportData = await storage.generateExcelReport();
            res.json({ data: reportData });
        } catch (error) {
            console.error("Excel export failed:", error);
            res.status(500).json({ message: "Failed to generate Excel report" });
        }
    });

    // Direct GET download for multi-sheet official university Excel workbook
    router.get("/api/admin/export-excel", requireRole([UserRole.ADMIN, UserRole.COORDINATOR]), async (req: Request, res: Response) => {
        if (!isAuthenticatedRequest(req)) {
            return res.status(401).json({ message: "Unauthorized" });
        }

        try {
            const buffer = await storage.generateUniversityExcelReport();
            const safeDate = new Date().toISOString().replace(/[:.]/g, "-").replace("T", "_");
            const filename = `IU-APMP_University_Report_${safeDate}.xlsx`;

            res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
            res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
            res.setHeader('Content-Length', buffer.length.toString());
            res.send(buffer);
        } catch (error) {
            console.error("Excel export failed:", error);
            res.status(500).json({ message: "Failed to generate Excel report" });
        }
    });

    // Retrieve all active student enrollment number conflicts
    router.get("/api/admin/enrollment-conflicts", requireRole([UserRole.ADMIN, UserRole.COORDINATOR]), async (_req: Request, res: Response) => {
        try {
            const conflicts = await storage.getEnrollmentConflicts();
            res.json({ conflicts, count: conflicts.length });
        } catch (error: any) {
            console.error("Failed to fetch enrollment conflicts:", error);
            res.status(500).json({ message: "Failed to fetch enrollment conflicts" });
        }
    });

    // Resolve an enrollment conflict by changing a student's enrollment number
    router.post("/api/admin/resolve-enrollment-conflict", requireRole([UserRole.ADMIN, UserRole.COORDINATOR]), async (req: Request, res: Response) => {
        try {
            const { userId, newEnrollmentNumber } = req.body;
            const parsedUserId = parseInt(userId);

            if (isNaN(parsedUserId) || parsedUserId <= 0) {
                return res.status(400).json({ message: "Valid student ID is required", code: "INVALID_USER_ID" });
            }

            if (!newEnrollmentNumber || typeof newEnrollmentNumber !== "string" || !newEnrollmentNumber.trim()) {
                return res.status(400).json({ message: "New enrollment number is required", code: "ENROLLMENT_REQUIRED" });
            }

            const cleanEnrollment = newEnrollmentNumber.trim();
            const updatedStudent = await storage.resolveEnrollmentConflict(parsedUserId, cleanEnrollment);

            // Notify Admins if a Coordinator resolved the conflict
            const callerRole = (req.user as any)?.role;
            if (callerRole === UserRole.COORDINATOR) {
                const admins = await storage.getUsersByRole(UserRole.ADMIN);
                for (const admin of admins) {
                    await storage.createNotification({
                        userId: admin.id,
                        title: "Enrollment Conflict Resolved",
                        message: `Coordinator ${(req.user as any).firstName} updated enrollment for ${updatedStudent.firstName} ${updatedStudent.lastName} to ${cleanEnrollment}.`
                    });
                }
            }

            const { password, ...userWithoutPassword } = updatedStudent;
            res.status(200).json({
                message: "Enrollment conflict resolved successfully",
                user: userWithoutPassword
            });
        } catch (error: any) {
            console.error("Failed to resolve enrollment conflict:", error);
            if (isKnownDomainError(error, ENROLLMENT_CONFLICT_DOMAIN_ERRORS)) {
                return res.status(400).json({ message: error.message, code: "RESOLVE_FAILED" });
            }
            res.status(500).json({ message: "Failed to resolve enrollment conflict", code: "RESOLVE_FAILED" });
        }
    });

    // Retrieve all active supervisor allotment conflicts
    router.get("/api/admin/supervisor-conflicts", requireRole([UserRole.ADMIN, UserRole.COORDINATOR]), async (_req: Request, res: Response) => {
        try {
            const conflicts = await storage.getSupervisorConflicts();
            res.json({ conflicts, count: conflicts.length });
        } catch (error: any) {
            console.error("Failed to fetch supervisor conflicts:", error);
            res.status(500).json({ message: "Failed to fetch supervisor conflicts" });
        }
    });

    // Resolve a supervisor conflict using Option 1 ("copy") or Option 2 ("migrate")
    router.post("/api/admin/supervisor-conflicts/resolve", requireRole([UserRole.ADMIN, UserRole.COORDINATOR]), async (req: Request, res: Response) => {
        try {
            const { groupId, resolution, newSupervisorId } = req.body;
            const parsedGroupId = parseInt(groupId);

            if (isNaN(parsedGroupId) || parsedGroupId <= 0) {
                return res.status(400).json({ message: "Valid group ID is required", code: "INVALID_GROUP_ID" });
            }

            if (resolution !== "copy" && resolution !== "migrate") {
                return res.status(400).json({ message: "Resolution must be either 'copy' (Option 1) or 'migrate' (Option 2)", code: "INVALID_RESOLUTION" });
            }

            const parsedNewSupervisorId = newSupervisorId ? parseInt(newSupervisorId) : undefined;
            if (newSupervisorId && (isNaN(parsedNewSupervisorId!) || parsedNewSupervisorId! <= 0)) {
                return res.status(400).json({ message: "Invalid new supervisor ID", code: "INVALID_SUPERVISOR_ID" });
            }

            const adminUser = req.user ? {
                id: req.user.id,
                firstName: req.user.firstName,
                lastName: req.user.lastName,
            } : undefined;

            const result = await storage.resolveSupervisorConflict(parsedGroupId, resolution, {
                adminUser,
                newSupervisorId: parsedNewSupervisorId,
            });

            res.json(result);
        } catch (error: any) {
            console.error("Failed to resolve supervisor conflict:", error);
            if (isKnownDomainError(error, SUPERVISOR_CONFLICT_DOMAIN_ERRORS)) {
                return res.status(400).json({ message: error.message, code: "RESOLVE_FAILED" });
            }
            res.status(500).json({ message: "Failed to resolve supervisor conflict", code: "RESOLVE_FAILED" });
        }
    });

    // Create a new user (Admin and Coordinator accessible)
    router.post("/api/admin/users", requireRole([UserRole.ADMIN, UserRole.COORDINATOR]), async (req: Request, res: Response, next: any) => {
        try {
            const { confirmPassword, ...userData } = req.body;
            const callerRole = (req.user as any)?.role;

            const username = String(userData.username || "").trim();
            const email = String(userData.email || "").trim().toLowerCase();
            const firstName = String(userData.firstName || "").trim();
            const lastName = String(userData.lastName || "").trim();

            if (!username) {
                return res.status(400).json({ message: "Username is required", code: "USERNAME_REQUIRED" });
            }
            if (!email) {
                return res.status(400).json({ message: "Email is required", code: "EMAIL_REQUIRED" });
            }
            if (!firstName) {
                return res.status(400).json({ message: "First name is required", code: "FIRST_NAME_REQUIRED" });
            }

            const existingUser = await storage.getUserByUsername(username);
            if (existingUser) {
                return res.status(400).json({ message: "Username already exists", code: "USERNAME_EXISTS" });
            }

            const existingEmail = await storage.getUserByEmail(email);
            if (existingEmail) {
                return res.status(400).json({ message: "Email is already registered", code: "EMAIL_EXISTS" });
            }

            // RBAC checks for high-privilege roles
            if (userData.role === UserRole.ADMIN) {
                if (callerRole === UserRole.COORDINATOR) {
                    return res.status(403).json({ message: "Coordinators cannot create Administrator accounts", code: "FORBIDDEN" });
                }
                const users = await storage.getAllUsers();
                const existingAdmin = users.find(u => u.role === UserRole.ADMIN);
                if (existingAdmin) {
                    return res.status(403).json({
                        message: "An Admin account already exists. Only one Admin account is allowed in the system.",
                        code: "SINGLE_ADMIN_LIMIT"
                    });
                }
            }

            if (userData.role === UserRole.COORDINATOR) {
                const users = await storage.getAllUsers();
                const existingCoordinator = users.find(u => u.role === UserRole.COORDINATOR);
                if (existingCoordinator) {
                    return res.status(403).json({
                        message: "A Coordinator account already exists. Only one Coordinator account is allowed in the system.",
                        code: "SINGLE_COORDINATOR_LIMIT"
                    });
                }
            }

            // Validate enrollment number and course for students
            if (userData.role === UserRole.STUDENT) {
                const cleanEnrollment = String(userData.enrollmentNumber || "").trim();
                if (!cleanEnrollment) {
                    return res.status(400).json({
                        message: "Enrollment number is required for student registration",
                        code: "ENROLLMENT_REQUIRED"
                    });
                }
                const existingEnrollment = await storage.getUserByEnrollmentNumber(cleanEnrollment);
                if (existingEnrollment) {
                    return res.status(400).json({
                        message: "This enrollment number is already registered",
                        code: "ENROLLMENT_EXISTS"
                    });
                }
                if (userData.course && !["BCA", "MCA"].includes(userData.course)) {
                    return res.status(400).json({ message: "Course must be either BCA or MCA", code: "INVALID_COURSE" });
                }
                userData.enrollmentNumber = cleanEnrollment;
            } else {
                // Non-student accounts should not store student enrollment or course
                userData.enrollmentNumber = null;
                userData.course = null;
            }

            if (!userData.password || userData.password.length < 6) {
                return res.status(400).json({ message: "Password must be at least 6 characters long", code: "PASSWORD_TOO_SHORT" });
            }

            const hashedPassword = await hashPassword(userData.password);
            const createPayload: Record<string, any> = {
                username,
                email,
                firstName,
                lastName,
                password: hashedPassword,
                forcePasswordReset: false,
            };
            const allowedCreateFields = [
                "role",
                "department",
                "designation",
                "empId",
                "enrollmentNumber",
                "course",
                "mobile",
                "prefix",
                "githubUsername",
                "githubProfileUrl",
                "githubRepoUrl",
                "githubEmail",
            ] as const;
            for (const field of allowedCreateFields) {
                if (userData[field] !== undefined) {
                    createPayload[field] = userData[field];
                }
            }
            const user = await storage.createUser(createPayload as any);

            const { password, ...userWithoutPassword } = user;
            res.status(201).json(userWithoutPassword);
        } catch (error: any) {
            console.error("Failed to create user:", error);
            if (error?.code === "23505") {
                return res.status(400).json({
                    message: "A user with this username or email already exists.",
                    code: "DUPLICATE_ENTRY"
                });
            }
            res.status(500).json({ message: "Failed to create user" });
        }
    });

    // Update existing user (password change, profile details, course)
    router.patch("/api/admin/users/:id", requireRole([UserRole.ADMIN, UserRole.COORDINATOR]), async (req: Request, res: Response, next: any) => {
        try {
            const userId = parsePositiveIntParam(req.params.id);
            if (!userId) {
                return res.status(400).json({ message: "Invalid user ID", code: "INVALID_USER_ID" });
            }
            const { confirmPassword, id, ...updateData } = req.body;
            const callerRole = (req.user as any)?.role;

            const existingUser = await storage.getUser(userId);
            if (!existingUser) {
                return res.status(404).json({ message: "User not found", code: "USER_NOT_FOUND" });
            }

            // Security guardrails for Coordinators
            if (callerRole === UserRole.COORDINATOR) {
                if (existingUser.role === UserRole.ADMIN) {
                    return res.status(403).json({
                        message: "Coordinators cannot modify administrator accounts",
                        code: "FORBIDDEN_TARGET_ADMIN"
                    });
                }
                if (existingUser.role === UserRole.COORDINATOR) {
                    return res.status(403).json({
                        message: "Coordinators cannot modify coordinator accounts",
                        code: "FORBIDDEN_TARGET_COORDINATOR"
                    });
                }
                if (updateData.role === UserRole.ADMIN) {
                    return res.status(403).json({
                        message: "Coordinators cannot assign the Administrator role",
                        code: "FORBIDDEN_ROLE_ELEVATION"
                    });
                }
                if (updateData.role === UserRole.COORDINATOR) {
                    return res.status(403).json({
                        message: "Coordinators cannot assign the Coordinator role",
                        code: "FORBIDDEN_ROLE_ELEVATION"
                    });
                }
            }

            // Validate course if role is being updated to student or if user is a student
            if (updateData.role === "student" || (existingUser.role === "student" && updateData.course !== undefined)) {
                if (updateData.course && !["BCA", "MCA"].includes(updateData.course)) {
                    return res.status(400).json({ message: "Course must be either BCA or MCA", code: "INVALID_COURSE" });
                }
            } else if (updateData.role && updateData.role !== "student") {
                // Clear course if role is changed to non-student
                updateData.course = null;
                updateData.enrollmentNumber = null;
            }

            // Validate enrollment number uniqueness if modified
            if (updateData.enrollmentNumber !== undefined && updateData.enrollmentNumber !== null) {
                const cleanEnrollment = String(updateData.enrollmentNumber).trim();
                updateData.enrollmentNumber = cleanEnrollment;
                if (cleanEnrollment && cleanEnrollment !== existingUser.enrollmentNumber) {
                    const conflictingStudent = await storage.getUserByEnrollmentNumber(cleanEnrollment);
                    if (conflictingStudent && conflictingStudent.id !== userId) {
                        return res.status(400).json({
                            message: `Enrollment number ${cleanEnrollment} is already assigned to ${conflictingStudent.firstName} ${conflictingStudent.lastName}`,
                            code: "ENROLLMENT_EXISTS"
                        });
                    }
                }
            }

            // Validate email uniqueness if modified
            if (updateData.email) {
                const cleanEmail = String(updateData.email).trim().toLowerCase();
                updateData.email = cleanEmail;
                if (cleanEmail && cleanEmail !== existingUser.email?.toLowerCase()) {
                    const existingEmail = await storage.getUserByEmail(cleanEmail);
                    if (existingEmail && existingEmail.id !== userId) {
                        return res.status(400).json({
                            message: `Email ${cleanEmail} is already registered to another user`,
                            code: "EMAIL_EXISTS"
                        });
                    }
                }
            }

            // Validate username uniqueness if modified
            if (updateData.username) {
                const cleanUsername = String(updateData.username).trim();
                updateData.username = cleanUsername;
                if (cleanUsername && cleanUsername !== existingUser.username) {
                    const existingUsername = await storage.getUserByUsername(cleanUsername);
                    if (existingUsername && existingUsername.id !== userId) {
                        return res.status(400).json({
                            message: `Username ${cleanUsername} is already taken`,
                            code: "USERNAME_EXISTS"
                        });
                    }
                }
            }

            // If password is being updated, validate length, hash it, and ensure forced reset is cleared
            if (updateData.password) {
                if (typeof updateData.password !== "string" || updateData.password.trim().length < 6) {
                    return res.status(400).json({
                        message: "Password must be at least 6 characters long",
                        code: "PASSWORD_TOO_SHORT"
                    });
                }
                updateData.password = await hashPassword(updateData.password.trim());
                // Explicitly clear forced password reset so students can log in directly without prompt
                updateData.forcePasswordReset = false;
            }

            // Normalize optional GitHub profile fields when edited by Admin/Coordinator
            if (
                updateData.githubUsername !== undefined ||
                updateData.githubProfileUrl !== undefined ||
                updateData.githubRepoUrl !== undefined ||
                updateData.githubEmail !== undefined
            ) {
                const rawUsername = String(updateData.githubUsername ?? "").trim();
                if (!rawUsername) {
                    updateData.githubUsername = null;
                    updateData.githubProfileUrl = null;
                    updateData.githubRepoUrl = null;
                    updateData.githubEmail = null;
                } else {
                    try {
                        const normalized = normalizeGithubProfile({
                            githubUsername: rawUsername,
                            githubProfileUrl: updateData.githubProfileUrl,
                            githubRepoUrl: updateData.githubRepoUrl,
                            githubEmail: updateData.githubEmail,
                        });
                        Object.assign(updateData, normalized, { githubUpdatedAt: new Date() });
                    } catch (err: any) {
                        return res.status(400).json({
                            message: err?.errors?.[0]?.message || err?.message || "Invalid GitHub profile details",
                            code: "INVALID_GITHUB_PROFILE",
                        });
                    }
                }
            }

            const allowedUpdateFields = [
                "username",
                "password",
                "email",
                "firstName",
                "lastName",
                "role",
                "department",
                "designation",
                "empId",
                "enrollmentNumber",
                "course",
                "mobile",
                "prefix",
                "githubUsername",
                "githubProfileUrl",
                "githubRepoUrl",
                "githubEmail",
                "githubUpdatedAt",
            ] as const;
            const safeUpdatePayload: Record<string, any> = {};
            for (const field of allowedUpdateFields) {
                if (updateData[field] !== undefined) {
                    safeUpdatePayload[field] = updateData[field];
                }
            }
            if (updateData.forcePasswordReset !== undefined && (callerRole === UserRole.ADMIN || updateData.password)) {
                safeUpdatePayload.forcePasswordReset = Boolean(updateData.forcePasswordReset);
            }

            const user = await storage.updateUser(userId, safeUpdatePayload);
            if (!user) {
                return res.status(404).json({ message: "User not found", code: "USER_NOT_FOUND" });
            }

            // Notify Admins if a Coordinator made this change
            if (req.user && callerRole === "coordinator") {
                const admins = await storage.getUsersByRole("admin" as any);
                for (const admin of admins) {
                    await storage.createNotification({
                        userId: admin.id,
                        title: "Account Updated",
                        message: `Coordinator ${(req.user as any).firstName} updated the account for ${user.firstName} ${user.lastName}.`
                    });
                }
            }

            const { password, ...userWithoutPassword } = user;
            res.status(200).json(userWithoutPassword);
        } catch (error: any) {
            console.error("Failed to update user:", error);
            if (error?.code === "23505") {
                return res.status(400).json({
                    message: "A user with this username or email already exists.",
                    code: "DUPLICATE_ENTRY"
                });
            }
            res.status(500).json({ message: "Failed to update user" });
        }
    });

    // Delete user (Admin and Coordinator accessible with safeguards)
    router.delete("/api/admin/users/:id", requireRole([UserRole.ADMIN, UserRole.COORDINATOR]), async (req: Request, res: Response, next: any) => {
        try {
            const userId = parsePositiveIntParam(req.params.id);
            if (!userId) {
                return res.status(400).json({ message: "Invalid user ID", code: "INVALID_USER_ID" });
            }
            const callerRole = (req.user as any)?.role;

            const existingUser = await storage.getUser(userId);
            if (!existingUser) {
                return res.status(404).json({ message: "User not found", code: "USER_NOT_FOUND" });
            }

            // Coordinators cannot delete Administrator or Coordinator accounts
            if (callerRole === UserRole.COORDINATOR) {
                if (existingUser.role === UserRole.ADMIN || existingUser.role === UserRole.COORDINATOR) {
                    return res.status(403).json({
                        message: "Coordinators cannot delete administrator or coordinator accounts",
                        code: "FORBIDDEN_DELETE_STAFF"
                    });
                }
            }

            const success = await storage.deleteUser(userId);
            if (!success) {
                return res.status(404).json({ message: "User not found", code: "USER_NOT_FOUND" });
            }

            res.status(200).json({ message: "User deleted successfully", code: "USER_DELETED" });
        } catch (error) {
            next(error);
        }
    });

    // Reset user password to default credential (Enrollment No for Students, EmpID for Supervisors)
    router.post("/api/admin/users/:id/reset-password", requireRole([UserRole.ADMIN, UserRole.COORDINATOR]), async (req: Request, res: Response, next: any) => {
        try {
            const userId = parsePositiveIntParam(req.params.id);
            if (!userId) {
                return res.status(400).json({ message: "Invalid user ID", code: "INVALID_USER_ID" });
            }
            const callerRole = (req.user as any)?.role;

            const targetUser = await storage.getUser(userId);
            if (!targetUser) {
                return res.status(404).json({ message: "User not found", code: "USER_NOT_FOUND" });
            }

            // RBAC checks: Coordinators cannot reset Admin or Coordinator accounts
            if (callerRole === UserRole.COORDINATOR && (targetUser.role === UserRole.ADMIN || targetUser.role === UserRole.COORDINATOR)) {
                return res.status(403).json({
                    message: "Coordinators cannot reset passwords for administrator or coordinator accounts",
                    code: "FORBIDDEN_TARGET_STAFF"
                });
            }

            let defaultPassword = "";
            let defaultType = "";

            if (targetUser.role === UserRole.STUDENT) {
                const enrollment = typeof targetUser.enrollmentNumber === "string" ? targetUser.enrollmentNumber.trim() : "";
                defaultType = "Enrollment Number";
                if (!enrollment) {
                    return res.status(400).json({
                        message: "Cannot reset password: user has no enrollment number configured",
                        code: "NO_DEFAULT_CREDENTIAL"
                    });
                }
                defaultPassword = enrollment;
            } else if (targetUser.role === UserRole.SUPERVISOR) {
                const empId = typeof targetUser.empId === "string" ? targetUser.empId.trim() : "";
                defaultType = "Employee ID";
                if (!empId) {
                    return res.status(400).json({
                        message: "Cannot reset password: user has no Employee ID configured",
                        code: "NO_DEFAULT_CREDENTIAL"
                    });
                }
                defaultPassword = empId;
            } else {
                return res.status(400).json({
                    message: "Default password reset is only supported for students (Enrollment Number) and supervisors (Employee ID)",
                    code: "UNSUPPORTED_ROLE"
                });
            }

            // Hash the default password and set forcePasswordReset: true so user is prompted to change it on next login
            const hashedPassword = await hashPassword(defaultPassword);
            const updatedUser = await storage.updateUser(userId, {
                password: hashedPassword,
                forcePasswordReset: true,
            });

            // Notify Admins if a Coordinator performed the reset
            if (req.user && callerRole === UserRole.COORDINATOR) {
                const admins = await storage.getUsersByRole(UserRole.ADMIN);
                for (const admin of admins) {
                    await storage.createNotification({
                        userId: admin.id,
                        title: "Password Reset to Default",
                        message: `Coordinator ${(req.user as any).firstName} reset the password for ${targetUser.firstName} ${targetUser.lastName} (${targetUser.role}) to their default ${defaultType}.`
                    });
                }
            }

            const { password, ...userWithoutPassword } = updatedUser || targetUser;
            res.status(200).json({
                message: `Password successfully reset to default ${defaultType}. The user will be required to set a new password on their next login.`,
                code: "PASSWORD_RESET_DEFAULT_SUCCESS",
                defaultType,
                user: userWithoutPassword,
            });
        } catch (error) {
            next(error);
        }
    });

    // Download demo Excel format generated via ExcelJS
    // Enables coordinators and administrators to acquire the official onboarding template
    router.get("/api/admin/onboarding/demo-template", requireRole([UserRole.ADMIN, UserRole.COORDINATOR]), async (req: Request, res: Response) => {
        try {
            const buffer = await generateDemoFormatExcel();
            res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
            res.setHeader("Content-Disposition", "attachment; filename=APMS_Student_Onboarding_Demo_Format.xlsx");
            res.send(buffer);
        } catch (error: any) {
            console.error("Error generating demo template:", error);
            res.status(500).json({ message: "Failed to generate Excel demo template" });
        }
    });

    // Bulk onboarding of students and teams with mandatory BCA/MCA data isolation
    // Parses multiple sheets, provisions accounts with forced password reset, and binds teams
    // Supports SSE / streaming progress updates via ?stream=true or Accept: text/event-stream
    router.post(
        "/api/admin/onboarding/upload",
        requireRole([UserRole.ADMIN, UserRole.COORDINATOR]),
        upload.single("file"),
        async (req: Request, res: Response) => {
            if (!isAuthenticatedRequest(req)) {
                return res.status(401).json({ message: "Unauthorized" });
            }

            const isStreaming = req.query.stream === "true" || req.headers.accept === "text/event-stream";

            if (isStreaming) {
                res.setHeader("Content-Type", "text/event-stream");
                res.setHeader("Cache-Control", "no-cache, no-transform");
                res.setHeader("Connection", "keep-alive");
                res.setHeader("X-Accel-Buffering", "no");
                res.flushHeaders?.();
            }

            const sendProgress = (p: IOnboardingProgress) => {
                if (isStreaming) {
                    res.write(`data: ${JSON.stringify(p)}\n\n`);
                }
            };

            try {
                if (!req.file) {
                    const errMsg = "Please select an Excel file (.xlsx) to continue";
                    if (isStreaming) {
                        sendProgress({ stage: "error", percent: 100, message: errMsg });
                        return res.end();
                    }
                    return res.status(400).json({ message: errMsg });
                }

                const targetCourseRaw = typeof req.body.course === "string" ? req.body.course.trim().toUpperCase() : "";
                if (targetCourseRaw !== "BCA" && targetCourseRaw !== "MCA") {
                    const errMsg = "Target academic program (BCA or MCA) is required for strict data isolation";
                    if (isStreaming) {
                        sendProgress({ stage: "error", percent: 100, message: errMsg });
                        return res.end();
                    }
                    return res.status(400).json({ message: errMsg });
                }
                const targetCourse = targetCourseRaw as "BCA" | "MCA";

                sendProgress({
                    stage: "parsing",
                    percent: 10,
                    message: "Analyzing worksheets and workbook structure...",
                });

                // Multi-sheet parsing using the ExcelJS-based service
                const parsedData = await parseStudentOnboardingExcel(req.file.buffer);

                if (parsedData.students.length === 0) {
                    const errMsg = "No valid student records with enrollment numbers found in any sheet";
                    if (isStreaming) {
                        sendProgress({ stage: "error", percent: 100, message: errMsg });
                        return res.end();
                    }
                    return res.status(400).json({ message: errMsg });
                }

                sendProgress({
                    stage: "parsing",
                    percent: 20,
                    message: `Discovered ${parsedData.sheetNames.length} sheet(s) with ${parsedData.students.length} student records`,
                    current: 0,
                    total: parsedData.students.length,
                    detail: `Sheets: ${parsedData.sheetNames.join(", ")}`,
                });

                // Automated provisioning in database with course and team isolation
                const result = await storage.bulkOnboardStudentsAndTeams(
                    parsedData.students,
                    targetCourse,
                    req.user.id,
                    (p) => {
                        sendProgress(p);
                    }
                );

                if (isStreaming) {
                    sendProgress({
                        stage: "completed",
                        percent: 100,
                        message: result.message,
                        result
                    });
                    return res.end();
                } else {
                    return res.status(200).json(result);
                }
            } catch (error: any) {
                console.error("Error during bulk onboarding:", error);
                const errMsg = "Failed to process Excel file. Please check the workbook format and try again.";
                if (isStreaming) {
                    sendProgress({ stage: "error", percent: 100, message: errMsg });
                    return res.end();
                } else {
                    res.status(500).json({ message: errMsg });
                }
            }
        }
    );

    // Download demo Excel format for supervisors matching "Updated Staff List with all details.xls"
    router.get(
        "/api/admin/onboarding/supervisor/demo-template",
        requireRole([UserRole.ADMIN, UserRole.COORDINATOR]),
        async (req: Request, res: Response) => {
            try {
                const buffer = await generateSupervisorDemoFormatExcel();
                res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
                res.setHeader("Content-Disposition", "attachment; filename=APMS_Supervisor_Staff_List_Demo_Format.xlsx");
                res.send(buffer);
            } catch (error: any) {
                console.error("Error generating supervisor demo template:", error);
                res.status(500).json({ message: "Failed to generate supervisor Excel demo template" });
            }
        }
    );

    // Bulk onboarding of supervisors exclusively
    // Parses .xls or .xlsx, provisions supervisor accounts with empId as username/initial password
    // Enforces forcePasswordReset: true and extracts designation, prefix, mobile, department
    router.post(
        "/api/admin/onboarding/supervisor/upload",
        requireRole([UserRole.ADMIN, UserRole.COORDINATOR]),
        upload.single("file"),
        async (req: Request, res: Response) => {
            if (!isAuthenticatedRequest(req)) {
                return res.status(401).json({ message: "Unauthorized" });
            }

            const isStreaming = req.query.stream === "true" || req.headers.accept === "text/event-stream";

            if (isStreaming) {
                res.setHeader("Content-Type", "text/event-stream");
                res.setHeader("Cache-Control", "no-cache, no-transform");
                res.setHeader("Connection", "keep-alive");
                res.setHeader("X-Accel-Buffering", "no");
                res.flushHeaders?.();
            }

            const sendProgress = (p: any) => {
                if (isStreaming) {
                    res.write(`data: ${JSON.stringify(p)}\n\n`);
                }
            };

            try {
                if (!req.file) {
                    const errMsg = "Please select a supervisor Excel file (.xls or .xlsx) to continue";
                    if (isStreaming) {
                        sendProgress({ stage: "error", percent: 100, message: errMsg });
                        return res.end();
                    }
                    return res.status(400).json({ message: errMsg });
                }

                sendProgress({
                    stage: "parsing",
                    percent: 25,
                    message: "Parsing supervisor directory sheet...",
                });

                const parsed = await parseSupervisorOnboardingFile(req.file.buffer);

                sendProgress({
                    stage: "provisioning",
                    percent: 50,
                    message: `Extracted ${parsed.supervisors.length} supervisor records from ${parsed.department}. Provisioning accounts...`,
                    current: 0,
                    total: parsed.supervisors.length,
                });

                const result = await storage.bulkOnboardSupervisors(parsed.supervisors);

                if (isStreaming) {
                    sendProgress({
                        stage: "completed",
                        percent: 100,
                        message: result.message,
                        result,
                    });
                    return res.end();
                } else {
                    return res.status(200).json(result);
                }
            } catch (error: any) {
                console.error("Error during supervisor bulk onboarding:", error);
                const errMsg = "Failed to process supervisor file. Please check the workbook format and try again.";
                if (isStreaming) {
                    sendProgress({ stage: "error", percent: 100, message: errMsg });
                    return res.end();
                } else {
                    res.status(500).json({ message: errMsg });
                }
            }
        }
    );

    // =========================================================================
    // BULK PROJECT TOPIC ONBOARDING & VALIDATION
    // =========================================================================

    // Generate downloadable topic suggestions demo Excel template
    router.get(
        "/api/admin/onboarding/topics/demo-template",
        requireRole([UserRole.ADMIN, UserRole.COORDINATOR]),
        async (req: Request, res: Response) => {
            try {
                const buffer = await generateTopicDemoFormatExcel();
                res.setHeader(
                    "Content-Type",
                    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                );
                res.setHeader(
                    "Content-Disposition",
                    "attachment; filename=APMS_Project_Topics_Suggestions_Demo_Format.xlsx"
                );
                return res.send(buffer);
            } catch (error: any) {
                console.error("Error generating topic demo template:", error);
                res.status(500).json({ message: "Failed to generate topic demo template" });
            }
        }
    );

    // Upload, parse, cross-check and assign sequential PUGID26xxx IDs to project topics
    router.post(
        "/api/admin/onboarding/topics/upload",
        requireRole([UserRole.ADMIN, UserRole.COORDINATOR]),
        upload.single("file"),
        async (req: Request, res: Response) => {
            try {
                if (!req.file) {
                    return res.status(400).json({ message: "No Excel file was uploaded." });
                }

                const course = typeof req.body.course === "string" ? req.body.course.trim().toUpperCase() : "";
                if (course !== "BCA" && course !== "MCA") {
                    return res.status(400).json({
                        success: false,
                        message: "Target academic program (BCA or MCA) is required.",
                        totalRows: 0,
                        matchedSupervisors: 0,
                        unmatchedSupervisors: 0,
                        totalTopicsCreated: 0,
                        successRecords: [],
                        failureRecords: [],
                    });
                }
                const autoApprove = req.body.autoApprove !== "false";

                // 1. Parse Excel file containing faculty submissions
                const parsed = parseTopicOnboardingFile(req.file.buffer);
                if (!parsed.success || parsed.rows.length === 0) {
                    return res.status(400).json({
                        success: false,
                        message: parsed.message || "Failed to extract valid topic rows from uploaded workbook.",
                        totalRows: 0,
                        matchedSupervisors: 0,
                        unmatchedSupervisors: 0,
                        totalTopicsCreated: 0,
                        successRecords: [],
                        failureRecords: [],
                    });
                }

                // 2. Cross-check supervisors and insert with sequential PUGID26xxx IDs
                const result = await storage.bulkUploadProjectTopics(course, parsed.rows, {
                    autoApprove,
                });

                return res.status(200).json(result);
            } catch (error: any) {
                console.error("Error during project topic bulk upload:", error);
                return res.status(500).json({
                    success: false,
                    message: "Internal server error during topic bulk upload.",
                });
            }
        }
    );
}

