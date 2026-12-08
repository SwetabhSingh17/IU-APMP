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
