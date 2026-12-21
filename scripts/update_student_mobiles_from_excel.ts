import 'dotenv/config';
import fs from "fs";
import path from "path";
import ExcelJS from "exceljs";
import { db } from "../server/db";
import { users } from "../shared/schema";
import { eq } from "drizzle-orm";

interface MobileExceptionsConfig {
  /**
   * Optional disambiguation rules for duplicate/typo enrollment rows in the workbook.
   * Key: enrollment number; Value: substring that the row's student name must match (case-insensitive).
   */
  disambiguations?: Record<string, string>;
  /**
   * Optional explicit enrollment-to-mobile overrides loaded from an external JSON file.
   * Key: enrollment number; Value: { mobile: string; name?: string; sheet?: string }
   */
  overrides?: Record<string, { mobile: string; name?: string; sheet?: string }>;
}

function getUsageMessage(): string {
  return [
    "Usage:",
    "  tsx scripts/update_student_mobiles_from_excel.ts <excel-file> [--exceptions=<json-file>] [--apply]",
    "  STUDENT_MOBILES_EXCEL=<excel-file> [STUDENT_MOBILES_EXCEPTIONS=<json-file>] tsx scripts/update_student_mobiles_from_excel.ts [--apply]",
    "",
    "Environment Variables:",
    "  STUDENT_MOBILES_EXCEL       Path to the source Excel (.xlsx) workbook",
    "  STUDENT_MOBILES_EXCEPTIONS  Optional path to a JSON file containing { disambiguations, overrides }",
  ].join("\n");
}

function loadExceptionsConfig(exceptionsPath?: string): {
  disambiguations: Map<string, string>;
  overrides: Map<string, { mobile: string; name: string; sheet: string }>;
} {
  const disambiguations = new Map<string, string>();
  const overrides = new Map<string, { mobile: string; name: string; sheet: string }>();

  if (!exceptionsPath) {
    return { disambiguations, overrides };
  }

  const resolvedExceptionsPath = path.resolve(exceptionsPath);
  if (!fs.existsSync(resolvedExceptionsPath)) {
    throw new Error(`Exceptions JSON file not found at: ${resolvedExceptionsPath}`);
  }

  const raw = JSON.parse(fs.readFileSync(resolvedExceptionsPath, "utf8")) as unknown;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error(`Invalid exceptions JSON format in ${resolvedExceptionsPath}: expected an object.`);
  }

  const config = raw as MobileExceptionsConfig;

  if (config.disambiguations !== undefined) {
    if (!config.disambiguations || typeof config.disambiguations !== "object" || Array.isArray(config.disambiguations)) {
      throw new Error(`Invalid "disambiguations" in ${resolvedExceptionsPath}: expected an object map.`);
    }
    for (const [enroll, expectedNamePart] of Object.entries(config.disambiguations)) {
      const cleanEnroll = enroll.replace(/\s+/g, "");
      if (cleanEnroll && typeof expectedNamePart === "string" && expectedNamePart.trim()) {
        disambiguations.set(cleanEnroll, expectedNamePart.trim().toLowerCase());
      }
    }
  }

  if (config.overrides !== undefined) {
    if (!config.overrides || typeof config.overrides !== "object" || Array.isArray(config.overrides)) {
      throw new Error(`Invalid "overrides" in ${resolvedExceptionsPath}: expected an object map.`);
    }
    for (const [enroll, entry] of Object.entries(config.overrides)) {
      const cleanEnroll = enroll.replace(/\s+/g, "");
      if (!cleanEnroll || !entry || typeof entry !== "object") continue;
      const cleanMobile = normalizeMobile(entry.mobile);
      if (!cleanMobile) continue;
      overrides.set(cleanEnroll, {
        mobile: cleanMobile,
        name: typeof entry.name === "string" ? entry.name.trim() : "",
        sheet: typeof entry.sheet === "string" ? entry.sheet.trim() : "ExternalOverride",
      });
    }
  }

  console.log(
    `Loaded external exceptions config (${disambiguations.size} disambiguation rule(s), ${overrides.size} override(s)).\n`
  );

  return { disambiguations, overrides };
}

function getCellString(cell: ExcelJS.Cell | undefined): string {
  if (!cell) return "";
  try {
    const val = cell.value;
    if (val === null || val === undefined) return "";
    if (typeof val === "object") {
      if ("result" in val && val.result !== undefined && val.result !== null) return String(val.result).trim();
      if ("hyperlink" in (val as any)) {
        const hVal = val as any;
        if (hVal.text && typeof hVal.text === "string") return hVal.text.trim();
        if (hVal.hyperlink && typeof hVal.hyperlink === "string") return hVal.hyperlink.replace(/^mailto:/i, "").trim();
      }
      if ("richText" in val && Array.isArray(val.richText)) return val.richText.map((t) => t.text).join("").trim();
      if ("text" in val && typeof (val as any).text === "string") return (val as any).text.trim();
      return "";
    }
    return String(val).trim();
  } catch {
    return "";
  }
}

function normalizeMobile(raw: string): string | null {
  let digits = String(raw || "").replace(/[^0-9]/g, "");
  if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  return digits.length === 10 ? digits : (digits || null);
}

export async function runMobileUpdate(
  applyChanges: boolean = false,
  options?: { filePath?: string; exceptionsPath?: string }
) {
  console.log(`=== STUDENT MOBILE NUMBER UPDATE FROM EXCEL ===`);
  console.log(`Mode: ${applyChanges ? "APPLY (Writing to DB)" : "DRY RUN (Read Only)"}\n`);

  const rawFilePath = (options?.filePath ?? process.env.STUDENT_MOBILES_EXCEL ?? "").trim();
  if (!rawFilePath) {
    throw new Error(`Missing Excel workbook path.\n\n${getUsageMessage()}`);
  }

  const filePath = path.resolve(rawFilePath);
  if (!fs.existsSync(filePath)) {
    throw new Error(`Excel file not found at: ${filePath}`);
  }

  const rawExceptionsPath = (options?.exceptionsPath ?? process.env.STUDENT_MOBILES_EXCEPTIONS ?? "").trim();
  const { disambiguations, overrides } = loadExceptionsConfig(rawExceptionsPath || undefined);

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(fs.readFileSync(filePath));

  // Map of clean enrollment number -> normalized mobile & metadata
  const enrollmentToMobileMap = new Map<string, { mobile: string; name: string; sheet: string }>();

  for (const sheet of workbook.worksheets) {
    let enrollCol = -1;
    let mobileCol = -1;
    let nameCol = -1;

    for (let r = 1; r <= Math.min(10, sheet.rowCount); r++) {
      const row = sheet.getRow(r);
      row.eachCell((cell, colNumber) => {
        const text = getCellString(cell).toLowerCase().replace(/[^a-z0-9]/g, "");
        if (text.includes("enrollment")) enrollCol = colNumber;
        if (text.includes("mobile") || text.includes("phone")) mobileCol = colNumber;
        if (text.includes("name") && !text.includes("team")) nameCol = colNumber;
      });
      if (enrollCol !== -1 && mobileCol !== -1) break;
    }

    if (enrollCol === -1 || mobileCol === -1) continue;

    for (let r = 2; r <= sheet.rowCount; r++) {
      const row = sheet.getRow(r);
      const rawEnroll = getCellString(row.getCell(enrollCol)).replace(/\s+/g, "");
      if (!rawEnroll || rawEnroll.toLowerCase().includes("enrollment")) continue;

      const rawName = nameCol !== -1 ? getCellString(row.getCell(nameCol)).trim() : "";
      const rawMobile = getCellString(row.getCell(mobileCol)).trim();
      const cleanMobile = normalizeMobile(rawMobile);

      if (!cleanMobile) continue;

      const requiredNameSubstring = disambiguations.get(rawEnroll);
      if (requiredNameSubstring && !rawName.toLowerCase().includes(requiredNameSubstring)) {
        continue;
      }

      enrollmentToMobileMap.set(rawEnroll, {
        mobile: cleanMobile,
        name: rawName,
        sheet: sheet.name
      });
    }
  }

  // Apply optional external overrides loaded from JSON (keeps PII out of version control)
  for (const [enroll, entry] of overrides.entries()) {
    enrollmentToMobileMap.set(enroll, entry);
  }

  console.log(`Discovered ${enrollmentToMobileMap.size} valid student mobile mappings from Excel.\n`);

  // Fetch all students currently in the database
  const allDbStudents = await db.select({
    id: users.id,
    enrollmentNumber: users.enrollmentNumber,
    firstName: users.firstName,
    lastName: users.lastName,
    mobile: users.mobile,
    role: users.role,
    groupId: users.groupId,
  }).from(users).where(eq(users.role, "student"));

  console.log(`Found ${allDbStudents.length} student records in database.`);

  interface IPendingUpdate {
    userId: number;
    enrollmentNumber: string;
    studentName: string;
    oldMobile: string | null;
    newMobile: string;
  }

  const updatesToApply: IPendingUpdate[] = [];
  let alreadyMatchingCount = 0;
  let notInExcelCount = 0;

  for (const student of allDbStudents) {
    if (!student.enrollmentNumber) continue;
    const cleanEnroll = student.enrollmentNumber.trim();
    const excelEntry = enrollmentToMobileMap.get(cleanEnroll);

    if (!excelEntry) {
      notInExcelCount++;
      continue;
    }

    if (student.mobile === excelEntry.mobile) {
      alreadyMatchingCount++;
      continue;
    }

    updatesToApply.push({
      userId: student.id,
      enrollmentNumber: cleanEnroll,
      studentName: `${student.firstName} ${student.lastName}`.trim(),
      oldMobile: student.mobile,
      newMobile: excelEntry.mobile,
    });
  }

  console.log(`\nAnalysis Summary:`);
  console.log(`- Students already having the correct mobile: ${alreadyMatchingCount}`);
  console.log(`- Students needing mobile update: ${updatesToApply.length}`);
  console.log(`- Students not in Excel (already have mobile): ${notInExcelCount}`);
  console.log(`- Total coverage: ${alreadyMatchingCount + updatesToApply.length + notInExcelCount} / ${allDbStudents.length}`);

  if (updatesToApply.length > 0) {
    console.log(`\nSample first 5 updates:`);
    for (let i = 0; i < Math.min(5, updatesToApply.length); i++) {
      const u = updatesToApply[i];
      console.log(`  [${i + 1}] User #${u.userId} (${u.studentName}, Enroll: ${u.enrollmentNumber}): "${u.oldMobile || 'NULL'}" -> "${u.newMobile}"`);
    }
  }

  if (!applyChanges) {
    console.log(`\nDRY RUN complete. No changes were written to the database.`);
    return { applied: false, updatesCount: updatesToApply.length };
  }

  // Batch update execution to ensure persistence and zero connection drop
  console.log(`\nApplying updates to database in concurrent batches...`);
  const BATCH_SIZE = 50;
  for (let i = 0; i < updatesToApply.length; i += BATCH_SIZE) {
    const batch = updatesToApply.slice(i, i + BATCH_SIZE);
    await Promise.all(
      batch.map((update) =>
        db
          .update(users)
          .set({ mobile: update.newMobile })
          .where(eq(users.id, update.userId))
      )
    );
  }

  console.log(`✅ Successfully updated mobile numbers for ${updatesToApply.length} students!`);

  // Post-update verification
  const postCheck = await db.select({
    id: users.id,
    mobile: users.mobile,
  }).from(users).where(eq(users.role, "student"));

  const withValidMobile = postCheck.filter(s => s.mobile && s.mobile.length === 10);
  console.log(`Post-update verification: ${withValidMobile.length} / ${allDbStudents.length} students now have 10-digit mobile numbers.`);

  return { applied: true, updatesCount: updatesToApply.length };
}

// Execute if run directly
const cliArgs = process.argv.slice(2);
if (cliArgs.includes("--help") || cliArgs.includes("-h")) {
  console.log(getUsageMessage());
  process.exit(0);
}

const isApply = cliArgs.includes("--apply");
const fileFlag = cliArgs.find((arg) => arg.startsWith("--file="));
const exceptionsFlag = cliArgs.find((arg) => arg.startsWith("--exceptions="));
const positionalFile = cliArgs.find((arg) => !arg.startsWith("-"));

const cliFilePath =
  fileFlag !== undefined ? fileFlag.slice("--file=".length) : positionalFile;
const cliExceptionsPath =
  exceptionsFlag !== undefined ? exceptionsFlag.slice("--exceptions=".length) : undefined;

runMobileUpdate(isApply, {
  filePath: cliFilePath || process.env.STUDENT_MOBILES_EXCEL,
  exceptionsPath: cliExceptionsPath || process.env.STUDENT_MOBILES_EXCEPTIONS,
})
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Execution failed:", err instanceof Error ? err.message : err);
    process.exit(1);
  });
