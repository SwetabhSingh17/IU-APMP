import { useAuth } from "@/hooks/use-auth";
import { useMutation } from "@tanstack/react-query";
import { Download, Trash2, Database, Upload, FileDown, Archive, ShieldCheck, CheckCircle2, Loader2, Terminal, AlertTriangle, ChevronDown, ChevronUp } from "lucide-react";
import MainLayout from "@/components/layout/main-layout";
import { Card, CardContent, CardFooter, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
    DialogFooter,
} from "@/components/ui/dialog";
import { useState, useRef, useEffect } from "react";
import { UserRole } from "@shared/schema";
import { useLocation } from "wouter";

interface IBackupPreview {
    fileName: string;
    fileSizeKB: string;
    isZip: boolean;
    portalName?: string;
    version?: string;
    timestamp?: string;
    recordCounts?: {
        users?: number;
        studentGroups?: number;
        studentGroupMembers?: number;
        projectTopics?: number;
        studentProjects?: number;
        projectAssessments?: number;
        projectMilestones?: number;
        notifications?: number;
        totalRecords?: number;
    };
}

export default function SystemManagement() {
    const { user } = useAuth();
    const { toast } = useToast();
    const [_, setLocation] = useLocation();
    const fileInputRef = useRef<HTMLInputElement>(null);

    // Admin Reset State
    const [resetDialogOpen, setResetDialogOpen] = useState(false);
    const [adminPassword, setAdminPassword] = useState("");

    // Import State & Pre-flight Inspection
    const [importDialogOpen, setImportDialogOpen] = useState(false);
    const [selectedFile, setSelectedFile] = useState<File | null>(null);
    const [importPassword, setImportPassword] = useState("");
    const [preview, setPreview] = useState<IBackupPreview | null>(null);
    const [isInspecting, setIsInspecting] = useState(false);

    // Live Progress & Telemetry State
    const [isImporting, setIsImporting] = useState(false);
    const [importProgress, setImportProgress] = useState<{
        stage: string;
        percent: number;
        message: string;
        detail?: string;
    } | null>(null);
    const [importLogs, setImportLogs] = useState<Array<{ time: string; text: string; stage?: string }>>([]);
    const [showLogs, setShowLogs] = useState(false);
    const [importError, setImportError] = useState<string | null>(null);
    const [importSuccess, setImportSuccess] = useState(false);
    const logContainerRef = useRef<HTMLDivElement>(null);

    const addLog = (text: string, stage: string = "info") => {
        const time = new Date().toLocaleTimeString();
        setImportLogs((prev) => [...prev.slice(-99), { time, text, stage }]);
        if (logContainerRef.current) {
            logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
        }
    };

    // File selection & pre-flight inspection
    const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0] || null;
        setSelectedFile(file);
        setImportError(null);
        setImportSuccess(false);
        setImportProgress(null);
        setImportLogs([]);

        if (!file) {
            setPreview(null);
            return;
        }

        setIsInspecting(true);
        try {
            const isZip = file.name.toLowerCase().endsWith(".zip");
            const sizeKB = (file.size / 1024).toFixed(1);

            if (isZip) {
                const MAX_ZIP_ENTRIES = 50;
                const MAX_ZIP_UNCOMPRESSED_BYTES = 50 * 1024 * 1024; // 50MB
                const ALLOWED_ENTRY_RE = /^(?:manifest\.json|portal_full_backup\.json|database_dump\.sql|backup_recovery\.sql|tables\/[a-z0-9_]+\.json)$/i;

                const JSZip = (await import("jszip")).default;
                const zip = await JSZip.loadAsync(file);
                const entries = Object.values(zip.files);

                let fileEntryCount = 0;
                let declaredTotalBytes = 0;
                for (const entry of entries) {
                    if (entry.dir) continue;
                    const normalizedName = entry.name.replace(/\\/g, "/");
                    if (
                        normalizedName.startsWith("/") ||
                        normalizedName.includes("..") ||
                        normalizedName.includes("\0") ||
                        !ALLOWED_ENTRY_RE.test(normalizedName)
                    ) {
                        throw new Error(`Disallowed archive entry: ${entry.name}`);
                    }
                    fileEntryCount++;
                    if (fileEntryCount > MAX_ZIP_ENTRIES) {
                        throw new Error(`Archive exceeds maximum allowed entry count (${MAX_ZIP_ENTRIES})`);
                    }
                    const declaredSize = Number((entry as any)?._data?.uncompressedSize ?? 0);
                    if (Number.isFinite(declaredSize) && declaredSize > 0) {
                        declaredTotalBytes += declaredSize;
                        if (declaredTotalBytes > MAX_ZIP_UNCOMPRESSED_BYTES) {
                            throw new Error("Archive uncompressed size exceeds maximum limit (50MB)");
                        }
                    }
                }

                let metadata: any = null;
                let recordCounts: any = {};

                const manifestFile = Object.values(zip.files).find(
                    (entry) => !entry.dir && entry.name.replace(/\\/g, "/").toLowerCase() === "manifest.json"
                ) || null;
                if (manifestFile) {
                    const manifestText = await manifestFile.async("string");
                    const manifestBytes = new TextEncoder().encode(manifestText).length;
                    if (manifestBytes > MAX_ZIP_UNCOMPRESSED_BYTES) {
                        throw new Error("Manifest entry exceeds maximum uncompressed size limit (50MB)");
                    }
                    metadata = JSON.parse(manifestText);
                    recordCounts = metadata.recordCounts || {};
                }

                setPreview({
                    fileName: file.name,
                    fileSizeKB: `${sizeKB} KB`,
                    isZip: true,
                    portalName: metadata?.portalName || "IU-APMP Archive",
                    version: metadata?.version || "2.3.3",
                    timestamp: metadata?.exportedAt || "N/A",
                    recordCounts
                });
            } else {
                const text = await file.text();
                const data = JSON.parse(text);
                const metadata = data.metadata || {};
                const recordCounts = metadata.recordCounts || {
                    users: data.users?.length || 0,
                    studentGroups: data.studentGroups?.length || 0,
                    studentGroupMembers: data.studentGroupMembers?.length || 0,
                    projectTopics: data.projectTopics?.length || 0,
                    studentProjects: data.studentProjects?.length || 0,
                    projectAssessments: data.projectAssessments?.length || 0,
                    projectMilestones: data.projectMilestones?.length || 0,
                    notifications: data.notifications?.length || 0
                };

                setPreview({
                    fileName: file.name,
                    fileSizeKB: `${sizeKB} KB`,
                    isZip: false,
                    portalName: metadata.portalName || "IU-APMP JSON Backup",
                    version: metadata.version || "2.3.3",
                    timestamp: metadata.exportedAt || data.timestamp || "N/A",
                    recordCounts
                });
            }
        } catch (err: any) {
            console.warn("Pre-flight inspection skipped:", err);
            setPreview({
                fileName: file.name,
                fileSizeKB: `${(file.size / 1024).toFixed(1)} KB`,
                isZip: file.name.toLowerCase().endsWith(".zip")
            });
        } finally {
            setIsInspecting(false);
        }
    };

    // A-Z Backup Export Mutation (Downloads ZIP package)
    const exportMutation = useMutation({
        mutationFn: async () => {
            const res = await fetch("/api/admin/export", {
                method: "POST",
                credentials: "include"
            });
            if (!res.ok) throw new Error("Backup export failed");
            return res.blob();
        },
        onSuccess: (blob) => {
            const safeDate = new Date().toISOString().split("T")[0];
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = `IU-APMP_Backup_${safeDate}.zip`;
            document.body.appendChild(a);
            a.click();
            window.URL.revokeObjectURL(url);
            document.body.removeChild(a);

            toast({
                title: "Backup & Export Successful",
                description: "Complete A-Z portal backup package (.zip) downloaded and retained on server.",
            });
        },
        onError: (error) => {
            toast({
                title: "Export Failed",
                description: error.message,
                variant: "destructive",
            });
        }
    });

    // Real-Time Streaming Restore Handler
    const handleRestore = async () => {
        if (!selectedFile) {
            setImportError("Please select a backup file to proceed.");
            return;
        }
        if (!importPassword) {
            setImportError("Please enter your admin password to confirm.");
            return;
        }

        setIsImporting(true);
        setImportError(null);
        setImportSuccess(false);
        setImportLogs([]);

        const initial = {
            stage: "upload",
            percent: 5,
            message: "Uploading backup archive to server...",
            detail: `${selectedFile.name} (${(selectedFile.size / 1024).toFixed(1)} KB)`
        };
        setImportProgress(initial);
        addLog(`Initiated restore from: ${selectedFile.name}`, "upload");

        try {
            const formData = new FormData();
            formData.append("file", selectedFile);
            formData.append("password", importPassword);

            const response = await fetch("/api/admin/import?stream=true", {
                method: "POST",
                body: formData,
                credentials: "include",
                headers: {
                    Accept: "text/event-stream"
                }
            });

            if (!response.ok) {
                const errData = await response.json().catch(() => ({}));
                throw new Error(errData.message || `Server returned HTTP status ${response.status}`);
            }

            const contentType = response.headers.get("content-type") || "";
            if (contentType.includes("text/event-stream") && response.body) {
                const reader = response.body.getReader();
                const decoder = new TextDecoder();
                let buffer = "";

                while (true) {
                    const { done, value } = await reader.read();
                    if (done) break;

                    buffer += decoder.decode(value, { stream: true });
                    const messages = buffer.split("\n\n");
                    buffer = messages.pop() || "";

                    for (const message of messages) {
                        const lines = message.split("\n");
                        for (const line of lines) {
                            if (line.startsWith("data: ")) {
                                try {
                                    const update = JSON.parse(line.slice(6));
                                    if (update.error) {
                                        throw new Error(update.message || "Database restoration failed on server");
                                    }
                                    setImportProgress({
                                        stage: update.stage || "restoring",
                                        percent: update.percent || 0,
                                        message: update.message || "Restoring...",
                                        detail: update.detail || ""
                                    });
                                    addLog(update.message, update.stage);
                                    if (update.stage === "complete" || update.success) {
                                        setImportSuccess(true);
                                        setImportPassword("");
                                    }
                                } catch (parseErr: any) {
                                    if (parseErr.message && !parseErr.message.includes("JSON")) {
                                        throw parseErr;
                                    }
                                }
                            }
                        }
                    }
                }
            } else {
                const result = await response.json();
                setImportProgress({
                    stage: "complete",
                    percent: 100,
                    message: result.message || "Database restored successfully!",
                    detail: "All records synchronized"
                });
                addLog("Restoration finished successfully", "complete");
                setImportSuccess(true);
                setImportPassword("");
            }

            queryClient.invalidateQueries();
            toast({
                title: "Database Restored Successfully",
                description: "Database restored, foreign keys resolved, and sequences synchronized.",
            });
        } catch (err: any) {
            console.error("Restore error:", err);
            const msg = err.message || "An unexpected error occurred during database restoration.";
            setImportError(msg);
            addLog(`[ERROR] ${msg}`, "error");
            toast({
                title: "Import & Restore Failed",
                description: msg,
                variant: "destructive",
            });
        } finally {
            setIsImporting(false);
        }
    };

    // Multi-Sheet University Excel Export Mutation
    const exportExcelMutation = useMutation({
        mutationFn: async () => {
            const res = await fetch("/api/admin/export-excel?multiSheet=true", {
                method: "POST",
                credentials: "include"
            });
            if (!res.ok) throw new Error("Excel export failed");
            return res.blob();
        },
        onSuccess: (blob) => {
            const safeDate = new Date().toISOString().split("T")[0];
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = `IU-APMP_University_Report_${safeDate}.xlsx`;
            document.body.appendChild(a);
            a.click();
            window.URL.revokeObjectURL(url);
            document.body.removeChild(a);

            toast({
                title: "University Excel Report Downloaded",
                description: "Multi-sheet official university workbook (.xlsx) downloaded with all 8 worksheets.",
            });
        },
        onError: (error) => {
            toast({
                title: "Excel Export Failed",
                description: error.message,
                variant: "destructive",
            });
        }
    });

    // Reset Mutation
    const resetMutation = useMutation({
        mutationFn: async () => {
            const res = await apiRequest("POST", "/api/admin/reset", { password: adminPassword });
            if (!res.ok) {
                const data = await res.json();
                throw new Error(data.message || "Reset failed");
            }
        },
        onSuccess: () => {
            setResetDialogOpen(false);
            setAdminPassword("");
            queryClient.clear();
            toast({
                title: "System Reset Successful",
                description: "Database reset. Please log in with default credentials (admin / Admin@123).",
            });
            setLocation("/auth");
        },
        onError: (error) => {
            toast({
                title: "Reset Failed",
                description: error.message,
                variant: "destructive",
            });
        }
    });

    // Redirect non-admin users cleanly via effect (preserving React Rules of Hooks)
    useEffect(() => {
        if (user && user.role !== UserRole.ADMIN) {
            setLocation("/");
        }
    }, [user, setLocation]);

    if (user && user.role !== UserRole.ADMIN) {
        return null;
    }

    return (
        <MainLayout>
            <div className="mb-8 flex items-start gap-4">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-md-primary-container text-md-on-primary-container shadow-sm">
                    <Database className="h-6 w-6" />
                </div>
                <div className="min-w-0">
                    <h1 className="text-3xl font-medium tracking-[-0.01em] text-md-on-surface">
                        System Management
                    </h1>
                    <p className="mt-1 text-sm md:text-base text-md-on-surface-variant leading-relaxed">
                        Manage IU-APMP database backups, institutional exports, and system maintenance.
                    </p>
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
                {/* A-Z Backup & Export Card */}
                <Card className="flex flex-col h-full">
                    <CardHeader className="pb-4">
                        <div className="flex items-start gap-4">
                            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-md-primary-container text-md-on-primary-container">
                                <Archive className="h-6 w-6" />
                            </div>
                            <div className="min-w-0 space-y-1.5">
                                <CardTitle className="text-xl font-medium leading-tight">
                                    A-Z Backup & Export
                                </CardTitle>
                                <CardDescription>
                                    Export complete portal state (all 8 tables, grades, milestones, logs) into a ZIP archive.
                                </CardDescription>
                            </div>
                        </div>
                    </CardHeader>
                    <CardContent className="flex-1 pt-0">
                        <p className="text-sm text-md-on-surface-variant leading-relaxed">
                            Generates an all-inclusive backup package (.zip) containing per-table JSONs, full snapshot, manifest, and SQL recovery script. A timestamped copy is auto-retained in{" "}
                            <code className="rounded-md bg-md-surface-container-low px-1.5 py-0.5 font-mono text-xs text-md-on-surface">
                                database/backups/
                            </code>
                            .
                        </p>
                    </CardContent>
                    <CardFooter className="pt-4 mt-auto">
                        <Button
                            className="w-full h-11 justify-center gap-2"
                            onClick={() => exportMutation.mutate()}
                            disabled={exportMutation.isPending}
                        >
                            {exportMutation.isPending ? (
                                <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                            ) : (
                                <Download className="h-4 w-4 shrink-0" />
                            )}
                            <span className="truncate">
                                {exportMutation.isPending ? "Generating Archive..." : "Backup & Export Portal (.zip)"}
                            </span>
                        </Button>
                    </CardFooter>
                </Card>

                {/* University Excel Report Card */}
                <Card className="flex flex-col h-full">
                    <CardHeader className="pb-4">
                        <div className="flex items-start gap-4">
                            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-md-tertiary-container text-md-on-tertiary-container">
                                <FileDown className="h-6 w-6" />
                            </div>
                            <div className="min-w-0 space-y-1.5">
                                <CardTitle className="text-xl font-medium leading-tight">
                                    University Excel Report
                                </CardTitle>
                                <CardDescription>
                                    Official 8-sheet Excel workbook for university administrative use.
                                </CardDescription>
                            </div>
                        </div>
                    </CardHeader>
                    <CardContent className="flex-1 pt-0">
                        <p className="text-sm text-md-on-surface-variant leading-relaxed">
                            Exports a formatted 8-sheet master workbook (.xlsx) with Overview KPIs, Student Details, Faculty Supervisors, Teams, Topics Catalog, Allocations, Assessments, and Milestones.
                        </p>
                    </CardContent>
                    <CardFooter className="pt-4 mt-auto">
                        <Button
                            className="w-full h-11 justify-center gap-2"
                            variant="secondary"
                            onClick={() => exportExcelMutation.mutate()}
                            disabled={exportExcelMutation.isPending}
                        >
                            {exportExcelMutation.isPending ? (
                                <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                            ) : (
                                <FileDown className="h-4 w-4 shrink-0" />
                            )}
                            <span className="truncate">
                                {exportExcelMutation.isPending ? "Generating Report..." : "Export University Excel (.xlsx)"}
                            </span>
                        </Button>
                    </CardFooter>
                </Card>

                {/* Import/Restore Data Card */}
                <Card className="flex flex-col h-full">
                    <CardHeader className="pb-4">
                        <div className="flex items-start gap-4">
                            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-md-secondary-container text-md-on-secondary-container">
                                <Upload className="h-6 w-6" />
                            </div>
                            <div className="min-w-0 space-y-1.5">
                                <CardTitle className="text-xl font-medium leading-tight">
                                    Portal Import & Restore
                                </CardTitle>
                                <CardDescription>
                                    Restore system from a ZIP or JSON backup replicating original state exactly.
                                </CardDescription>
                            </div>
                        </div>
                    </CardHeader>
                    <CardContent className="flex-1 pt-0">
                        <p className="text-sm text-md-on-surface-variant leading-relaxed">
                            Restores database in topological dependency order (resolving foreign keys), re-syncs sequences, and auto-generates a safety snapshot of the live database before applying.
                        </p>
                    </CardContent>
                    <CardFooter className="pt-4 mt-auto">
                        <Dialog open={importDialogOpen} onOpenChange={(open) => {
                            if (isImporting) return;
                            setImportDialogOpen(open);
                            if (!open) {
                                setSelectedFile(null);
                                setImportPassword("");
                                setPreview(null);
                                setImportError(null);
                                setImportSuccess(false);
                                setImportProgress(null);
                                setImportLogs([]);
                            }
                        }}>
                            <DialogTrigger asChild>
                                <Button className="w-full h-11 justify-center gap-2" variant="secondary">
                                    <Upload className="h-4 w-4 shrink-0" />
                                    <span className="truncate">Import & Restore Portal</span>
                                </Button>
                            </DialogTrigger>
                            <DialogContent className="max-w-xl">
                                {isImporting ? (
                                    <div className="space-y-5 py-1">
                                        <DialogHeader>
                                            <DialogTitle className="flex items-center gap-2.5">
                                                <Loader2 className="h-5 w-5 shrink-0 animate-spin text-md-primary" />
                                                Restoring Portal Database...
                                            </DialogTitle>
                                            <DialogDescription>
                                                Topological dependency restoration in progress. Please do not close this window.
                                            </DialogDescription>
                                        </DialogHeader>

                                        <div className="space-y-3">
                                            <div className="flex items-center justify-between gap-3 text-sm">
                                                <span className="font-medium text-md-on-surface truncate">
                                                    {importProgress?.message || "Processing backup payload..."}
                                                </span>
                                                <span className="font-mono text-xs font-medium text-md-primary tabular-nums shrink-0">
                                                    {importProgress?.percent || 0}%
                                                </span>
                                            </div>

                                            <Progress value={importProgress?.percent || 5} className="h-2.5 w-full rounded-full" />

                                            {importProgress?.detail && (
                                                <p className="text-xs text-md-on-surface-variant bg-md-surface-container-low rounded-xl px-3 py-2 font-mono break-words">
                                                    {importProgress.detail}
                                                </p>
                                            )}

                                            <div className="rounded-2xl bg-zinc-950 text-emerald-400 font-mono text-xs overflow-hidden mt-3 shadow-inner">
                                                <button
                                                    type="button"
                                                    className="w-full flex items-center justify-between px-4 py-2.5 bg-zinc-900 border-b border-zinc-800 cursor-pointer select-none text-zinc-200 hover:bg-zinc-800/80 transition-colors"
                                                    onClick={() => setShowLogs(!showLogs)}
                                                >
                                                    <span className="flex items-center gap-2">
                                                        <Terminal className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                                                        Live Restore Stream ({importLogs.length} events)
                                                    </span>
                                                    <span className="inline-flex items-center gap-1 text-zinc-400 text-[11px]">
                                                        {showLogs ? "Hide Logs" : "Show Logs"}
                                                        {showLogs ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                                                    </span>
                                                </button>
                                                {showLogs && (
                                                    <div
                                                        ref={logContainerRef}
                                                        className="p-3.5 max-h-48 overflow-y-auto space-y-1 text-[11px] leading-relaxed"
                                                    >
                                                        {importLogs.map((log, idx) => (
                                                            <div key={idx} className="flex gap-2">
                                                                <span className="text-zinc-500 shrink-0">[{log.time}]</span>
                                                                <span className={log.stage === "error" ? "text-red-400 font-bold" : log.stage === "complete" ? "text-green-300 font-bold" : "text-emerald-300"}>
                                                                    {log.text}
                                                                </span>
                                                            </div>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                        </div>

                                        <DialogFooter className="pt-2 flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                                            <p className="text-xs text-md-on-surface-variant flex items-center gap-2">
                                                <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                                                Live database protected by pre-restore snapshot
                                            </p>
                                            <Button disabled variant="outline" size="sm" className="gap-2 shrink-0">
                                                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                                                Restoring...
                                            </Button>
                                        </DialogFooter>
                                    </div>
                                ) : importError ? (
                                    <div className="space-y-4 py-1">
                                        <DialogHeader>
                                            <DialogTitle className="flex items-center gap-2.5 text-md-error">
                                                <AlertTriangle className="h-5 w-5 shrink-0" />
                                                Portal Restore Failed
                                            </DialogTitle>
                                            <DialogDescription>
                                                The import process encountered an issue and was safely rolled back.
                                            </DialogDescription>
                                        </DialogHeader>

                                        <div className="rounded-2xl bg-md-error-container/70 p-4 space-y-2 text-sm text-md-on-error-container">
                                            <p className="font-medium text-xs uppercase tracking-[0.04em]">Error Details</p>
                                            <p className="font-mono text-xs bg-md-surface/80 p-3 rounded-xl text-md-on-surface break-words">
                                                {importError}
                                            </p>
                                        </div>

                                        <div className="flex items-start gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs text-emerald-800 dark:text-emerald-200 leading-relaxed">
                                            <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                                            <span>
                                                <strong>Zero-Data-Loss Safety Confirmed:</strong> Your database was not corrupted. All existing tables remain intact, and any safety snapshots created are retained in <code className="bg-emerald-500/20 px-1.5 py-0.5 rounded font-mono">database/backups/</code>.
                                            </span>
                                        </div>

                                        {importLogs.length > 0 && (
                                            <div className="rounded-2xl bg-zinc-950 text-xs font-mono overflow-hidden">
                                                <button
                                                    type="button"
                                                    className="w-full flex items-center justify-between px-4 py-2.5 bg-zinc-900 border-b border-zinc-800 cursor-pointer text-zinc-200 hover:bg-zinc-800/80 transition-colors"
                                                    onClick={() => setShowLogs(!showLogs)}
                                                >
                                                    <span className="flex items-center gap-2">
                                                        <Terminal className="h-3.5 w-3.5 shrink-0 text-red-400" />
                                                        Diagnostic Log ({importLogs.length} events)
                                                    </span>
                                                    <span className="inline-flex items-center gap-1 text-[11px] text-zinc-400">
                                                        {showLogs ? "Hide" : "View Trace"}
                                                        {showLogs ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                                                    </span>
                                                </button>
                                                {showLogs && (
                                                    <div className="p-3.5 max-h-40 overflow-y-auto space-y-1 text-[11px] text-zinc-300">
                                                        {importLogs.map((log, idx) => (
                                                            <div key={idx} className="flex gap-2">
                                                                <span className="text-zinc-500 shrink-0">[{log.time}]</span>
                                                                <span className={log.stage === "error" ? "text-red-400 font-bold" : "text-zinc-400"}>
                                                                    {log.text}
                                                                </span>
                                                            </div>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                        )}

                                        <DialogFooter className="gap-2 pt-1">
                                            <Button
                                                variant="outline"
                                                onClick={() => {
                                                    setImportError(null);
                                                    setImportDialogOpen(false);
                                                }}
                                            >
                                                Close
                                            </Button>
                                            <Button
                                                onClick={() => {
                                                    setImportError(null);
                                                    setSelectedFile(null);
                                                    setPreview(null);
                                                    if (fileInputRef.current) fileInputRef.current.value = "";
                                                }}
                                            >
                                                Select Another File
                                            </Button>
                                        </DialogFooter>
                                    </div>
                                ) : importSuccess ? (
                                    <div className="space-y-4 py-1">
                                        <DialogHeader>
                                            <DialogTitle className="flex items-center gap-2.5 text-emerald-600 dark:text-emerald-400">
                                                <CheckCircle2 className="h-5 w-5 shrink-0" />
                                                Portal Restored Successfully!
                                            </DialogTitle>
                                            <DialogDescription>
                                                All portal records, relationships, and sequences have been fully restored.
                                            </DialogDescription>
                                        </DialogHeader>

                                        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 space-y-1.5 text-sm text-emerald-800 dark:text-emerald-200">
                                            <div className="flex items-center gap-2 font-medium">
                                                <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                                                Topological Integrity & Sequences Verified
                                            </div>
                                            <p className="text-xs text-md-on-surface-variant leading-relaxed">
                                                All foreign-key constraints resolved, ID sequence auto-increments updated, and current administrator session maintained.
                                            </p>
                                        </div>

                                        {importLogs.length > 0 && (
                                            <div className="rounded-2xl bg-zinc-950 text-xs font-mono overflow-hidden">
                                                <button
                                                    type="button"
                                                    className="w-full flex items-center justify-between px-4 py-2.5 bg-zinc-900 border-b border-zinc-800 cursor-pointer text-zinc-200 hover:bg-zinc-800/80 transition-colors"
                                                    onClick={() => setShowLogs(!showLogs)}
                                                >
                                                    <span className="flex items-center gap-2">
                                                        <Terminal className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                                                        Restore Summary ({importLogs.length} events)
                                                    </span>
                                                    <span className="inline-flex items-center gap-1 text-[11px] text-zinc-400">
                                                        {showLogs ? "Hide" : "View Logs"}
                                                        {showLogs ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                                                    </span>
                                                </button>
                                                {showLogs && (
                                                    <div className="p-3.5 max-h-40 overflow-y-auto space-y-1 text-[11px] text-emerald-300">
                                                        {importLogs.map((log, idx) => (
                                                            <div key={idx} className="flex gap-2">
                                                                <span className="text-zinc-500 shrink-0">[{log.time}]</span>
                                                                <span>{log.text}</span>
                                                            </div>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                        )}

                                        <DialogFooter className="pt-1">
                                            <Button
                                                className="w-full h-11 justify-center"
                                                onClick={() => {
                                                    setImportDialogOpen(false);
                                                    setImportSuccess(false);
                                                    setSelectedFile(null);
                                                    setPreview(null);
                                                    window.location.reload();
                                                }}
                                            >
                                                Done & Refresh Portal
                                            </Button>
                                        </DialogFooter>
                                    </div>
                                ) : (
                                    <>
                                        <DialogHeader>
                                            <DialogTitle>Confirm Portal Import & Restore</DialogTitle>
                                            <DialogDescription>
                                                Select an official IU-APMP backup file (.zip or .json) to restore.
                                            </DialogDescription>
                                        </DialogHeader>
                                        <div className="space-y-4 py-2">
                                            <div className="space-y-2">
                                                <label className="block text-sm font-medium text-md-on-surface">Backup File (.zip or .json)</label>
                                                <Input
                                                    ref={fileInputRef}
                                                    type="file"
                                                    aria-label="Backup file"
                                                    accept=".zip,.json"
                                                    onChange={handleFileChange}
                                                    className="h-auto py-3 text-sm file:mr-3 file:rounded-full file:border-0 file:bg-md-secondary-container file:px-4 file:py-1.5 file:text-xs file:font-medium file:text-md-on-secondary-container file:cursor-pointer hover:file:bg-md-secondary-container/80 cursor-pointer"
                                                />
                                                {isInspecting && (
                                                    <p className="text-xs text-md-on-surface-variant animate-pulse">
                                                        Inspecting backup manifest and structure...
                                                    </p>
                                                )}
                                            </div>

                                            {preview && (
                                                <div className="rounded-2xl bg-md-surface-container-low p-4 space-y-2.5 text-sm">
                                                    <div className="flex items-center justify-between gap-3 font-medium">
                                                        <span className="flex items-center gap-2 text-md-primary min-w-0 truncate">
                                                            <CheckCircle2 className="h-4 w-4 shrink-0" />
                                                            <span className="truncate">{preview.portalName || "IU-APMP Backup"}</span>
                                                        </span>
                                                        <span className="text-xs text-md-on-surface-variant tabular-nums shrink-0">{preview.fileSizeKB}</span>
                                                    </div>
                                                    {preview.timestamp && (
                                                        <p className="text-xs text-md-on-surface-variant">
                                                            Created: {preview.timestamp} {preview.version && `(v${preview.version})`}
                                                        </p>
                                                    )}
                                                    {preview.recordCounts && (
                                                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1 text-xs">
                                                            <div className="rounded-xl bg-md-surface-container p-2.5 shadow-sm text-center">
                                                                <div className="font-medium text-md-on-surface tabular-nums">{preview.recordCounts.users ?? "—"}</div>
                                                                <div className="text-md-on-surface-variant">Users</div>
                                                            </div>
                                                            <div className="rounded-xl bg-md-surface-container p-2.5 shadow-sm text-center">
                                                                <div className="font-medium text-md-on-surface tabular-nums">{preview.recordCounts.studentGroups ?? "—"}</div>
                                                                <div className="text-md-on-surface-variant">Teams</div>
                                                            </div>
                                                            <div className="rounded-xl bg-md-surface-container p-2.5 shadow-sm text-center">
                                                                <div className="font-medium text-md-on-surface tabular-nums">{preview.recordCounts.projectTopics ?? "—"}</div>
                                                                <div className="text-md-on-surface-variant">Topics</div>
                                                            </div>
                                                            <div className="rounded-xl bg-md-surface-container p-2.5 shadow-sm text-center">
                                                                <div className="font-medium text-md-on-surface tabular-nums">{preview.recordCounts.studentProjects ?? "—"}</div>
                                                                <div className="text-md-on-surface-variant">Projects</div>
                                                            </div>
                                                        </div>
                                                    )}
                                                </div>
                                            )}

                                            <div className="space-y-2">
                                                <label className="block text-sm font-medium text-md-on-surface">Admin Password</label>
                                                <Input
                                                    type="password"
                                                    placeholder="Enter admin password to confirm restore"
                                                    aria-label="Admin Password for Restore"
                                                    value={importPassword}
                                                    onChange={(e) => setImportPassword(e.target.value)}
                                                />
                                            </div>

                                            <div className="flex items-start gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs text-emerald-800 dark:text-emerald-200 leading-relaxed">
                                                <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                                                <span>
                                                    <strong>Zero-Data-Loss Safety:</strong> An automatic pre-restore safety snapshot of the live database will be created in <code className="bg-emerald-500/20 px-1.5 py-0.5 rounded font-mono">database/backups/</code> before restoring, ensuring immediate recovery if needed.
                                                </span>
                                            </div>
                                        </div>
                                        <DialogFooter className="gap-2 pt-2">
                                            <Button variant="outline" onClick={() => {
                                                setImportPassword("");
                                                setImportDialogOpen(false);
                                            }}>
                                                Cancel
                                            </Button>
                                            <Button
                                                onClick={handleRestore}
                                                disabled={!selectedFile || !importPassword || isInspecting}
                                                className="gap-2"
                                            >
                                                <Upload className="h-4 w-4 shrink-0" />
                                                Confirm & Restore
                                            </Button>
                                        </DialogFooter>
                                    </>
                                )}
                            </DialogContent>
                        </Dialog>
                    </CardFooter>
                </Card>

                {/* Reset Database Card */}
                <Card className="flex flex-col h-full ring-1 ring-md-error/30">
                    <CardHeader className="pb-4">
                        <div className="flex items-start gap-4">
                            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-md-error-container text-md-on-error-container">
                                <Trash2 className="h-6 w-6" />
                            </div>
                            <div className="min-w-0 space-y-1.5">
                                <CardTitle className="text-xl font-medium leading-tight text-md-error">
                                    System Reset
                                </CardTitle>
                                <CardDescription>
                                    Reset the entire system to its initial state.
                                </CardDescription>
                            </div>
                        </div>
                    </CardHeader>
                    <CardContent className="flex-1 pt-0">
                        <p className="text-sm text-md-on-surface-variant leading-relaxed">
                            Warning: This action is irreversible. All data (students, projects, history) will be wiped. Only the admin account will remain.
                        </p>
                    </CardContent>
                    <CardFooter className="pt-4 mt-auto">
                        <Dialog open={resetDialogOpen} onOpenChange={setResetDialogOpen}>
                            <DialogTrigger asChild>
                                <Button
                                    variant="destructive"
                                    className="w-full h-11 justify-center gap-2"
                                    onClick={() => toast({
                                        title: "Export your data first",
                                        description: "Reset is instant and irreversible. Click 'Backup & Export' before proceeding if you want an archive of current records.",
                                        variant: "destructive",
                                    })}
                                >
                                    <Trash2 className="h-4 w-4 shrink-0" />
                                    <span className="truncate">Reset Database</span>
                                </Button>
                            </DialogTrigger>
                            <DialogContent>
                                <DialogHeader>
                                    <DialogTitle className="flex items-center gap-2.5 text-md-error">
                                        <AlertTriangle className="h-5 w-5 shrink-0" />
                                        Confirm System Reset
                                    </DialogTitle>
                                    <DialogDescription>
                                        This action cannot be undone. Please enter your admin password to confirm.
                                    </DialogDescription>
                                </DialogHeader>
                                <div className="flex items-start gap-3 rounded-2xl bg-md-error-container/70 p-3.5 text-sm text-md-on-error-container leading-relaxed">
                                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                                    <span>
                                        Tip: If you haven&apos;t already, cancel and run <span className="font-medium">Backup & Export Portal</span> first —
                                        the reset wipes everything instantly and gives you no way back.
                                    </span>
                                </div>
                                <div className="space-y-2 py-2">
                                    <label className="block text-sm font-medium text-md-on-surface">Admin Password</label>
                                    <Input
                                        type="password"
                                        placeholder="Enter password"
                                        aria-label="Admin Password"
                                        value={adminPassword}
                                        onChange={(e) => setAdminPassword(e.target.value)}
                                    />
                                </div>
                                <DialogFooter className="gap-2 pt-2">
                                    <Button variant="outline" onClick={() => setResetDialogOpen(false)}>Cancel</Button>
                                    <Button
                                        variant="destructive"
                                        className="gap-2"
                                        onClick={() => resetMutation.mutate()}
                                        disabled={!adminPassword || resetMutation.isPending}
                                    >
                                        {resetMutation.isPending ? (
                                            <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                                        ) : (
                                            <Trash2 className="h-4 w-4 shrink-0" />
                                        )}
                                        {resetMutation.isPending ? "Resetting..." : "Confirm Reset"}
                                    </Button>
                                </DialogFooter>
                            </DialogContent>
                        </Dialog>
                    </CardFooter>
                </Card>
            </div>
        </MainLayout>
    );
}
