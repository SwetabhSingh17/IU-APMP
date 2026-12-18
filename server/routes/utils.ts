import { Request } from "express";
import { User } from "@shared/schema";

export function isAuthenticatedRequest(req: Request): req is Request & { user: User } {
    return req.isAuthenticated() && req.user !== undefined;
}

export function parsePositiveIntParam(raw: string | undefined): number | null {
    if (!raw || !/^\d+$/.test(raw)) return null;
    const parsed = Number.parseInt(raw, 10);
    return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

export function sanitizeUser<T extends Record<string, any>>(u: T | null | undefined): Omit<T, "password" | "forcePasswordReset"> | T | null | undefined {
    if (!u || typeof u !== "object") return u;
    const { password, forcePasswordReset, ...rest } = u;
    return rest;
}

export function sanitizePublicUser<T extends Record<string, any>>(u: T | null | undefined) {
    if (!u || typeof u !== "object") return u;
    return {
        id: u.id,
        firstName: u.firstName,
        lastName: u.lastName,
        prefix: u.prefix,
        department: u.department,
        designation: u.designation,
    };
}

export function sanitizeTopic<T extends Record<string, any>>(
    t: T | null | undefined,
    options?: { publicSubmittedBy?: boolean }
): T | null | undefined {
    if (!t || typeof t !== "object") return t;
    if (!("submittedBy" in t) || !t.submittedBy) return t;
    return {
        ...t,
        submittedBy: options?.publicSubmittedBy
            ? sanitizePublicUser(t.submittedBy)
            : sanitizeUser(t.submittedBy),
    };
}

export function sanitizeProject<T extends Record<string, any>>(p: T | null | undefined): T | null | undefined {
    if (!p || typeof p !== "object") return p;
    const sanitized: Record<string, any> = { ...p };
    if ("student" in sanitized && sanitized.student) {
        sanitized.student = sanitizeUser(sanitized.student);
    }
    if ("supervisor" in sanitized && sanitized.supervisor) {
        sanitized.supervisor = sanitizeUser(sanitized.supervisor);
    }
    if ("topic" in sanitized && sanitized.topic) {
        sanitized.topic = sanitizeTopic(sanitized.topic);
    }
    return sanitized as T;
}
