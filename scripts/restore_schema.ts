import 'dotenv/config';
import { execFile } from 'child_process';
import { promisify } from 'util';
import * as path from 'path';
import * as fs from 'fs/promises';
import { DBStorage } from '../server/db-storage.js';

const execFileAsync = promisify(execFile);

// Parse command line arguments
const args = process.argv.slice(2);
const backupFile = args.find(arg => !arg.startsWith('--'));
const skipMigrations = args.includes('--skip-migrations');
const initAdminOnly = args.includes('--init-admin-only');

// Get database configuration from environment variables
const dbConfig = {
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT || '5432',
    database: process.env.DB_NAME || 'integral_project_hub',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || '',
};



async function initializeAdminUser() {
    try {
        console.log('🔧 Initializing default admin user...');
        const storage = new DBStorage();
        await storage.initializeDefaultUser();
        console.log('   ✅ Default admin check complete');
    } catch (error: any) {
        console.error('   ⚠️  Failed to initialize admin user:', error.message);
        throw error;
    }
}

function isInsideDirectory(dir: string, targetPath: string): boolean {
    const rel = path.relative(dir, targetPath);
    return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
}

function resolveBackupFilePath(input: string): { filepath: string; isRelative: boolean; backupsDir: string } {
    if (!input || input.includes('\0')) {
        throw new Error('Invalid backup file path.');
    }

    const backupsDir = path.resolve(process.cwd(), 'database', 'backups');

    if (path.isAbsolute(input)) {
        return { filepath: path.resolve(input), isRelative: false, backupsDir };
    }

    // Allow relative paths that resolve inside database/backups (e.g. "database/backups/backup.sql")
    const candidateFromCwd = path.resolve(process.cwd(), input);
    if (isInsideDirectory(backupsDir, candidateFromCwd)) {
        return { filepath: candidateFromCwd, isRelative: true, backupsDir };
    }

    // Allow a bare filename with no path separators, resolved inside database/backups
    const baseName = path.basename(input);
    if (
        input === baseName &&
        baseName !== '.' &&
        baseName !== '..' &&
        !input.includes('/') &&
        !input.includes('\\')
    ) {
        const candidateFromBackups = path.resolve(backupsDir, baseName);
        if (isInsideDirectory(backupsDir, candidateFromBackups)) {
            return { filepath: candidateFromBackups, isRelative: true, backupsDir };
        }
    }

    throw new Error(
        `Invalid backup file path "${input}". Relative backup paths must remain inside ${backupsDir}.`
    );
}

async function restoreDatabase(filepath: string, enforceBackupsDir?: string) {
    try {
        console.log('🔄 Restoring database from backup...');
        console.log(`   Database: ${dbConfig.database}`);
        console.log(`   Backup file: ${filepath}`);

        // Verify backup file exists
        try {
            await fs.access(filepath);
        } catch {
            throw new Error(`Backup file not found: ${filepath}`);
        }

        // Guard against symlinks escaping backupsDir when a relative path was supplied
        if (enforceBackupsDir) {
            const realBackupsDir = await fs.realpath(enforceBackupsDir);
            const realFilePath = await fs.realpath(filepath);
            if (!isInsideDirectory(realBackupsDir, realFilePath)) {
                throw new Error(`Backup file resolves outside ${realBackupsDir}`);
            }
        }

        // Build psql argument array (no shell interpolation)
        const psqlArgs = [
            '-h', dbConfig.host,
            '-p', dbConfig.port,
            '-U', dbConfig.user,
            '-d', dbConfig.database,
            '-f', filepath,
            '-v', 'ON_ERROR_STOP=1',
        ];

        // Set password via environment variable
        const env = { ...process.env, PGPASSWORD: dbConfig.password };

        // Execute psql restore without shell
        const { stderr } = await execFileAsync('psql', psqlArgs, { env, shell: false });

        if (stderr && !stderr.includes('NOTICE')) {
            console.log('   Warnings:', stderr);
        }

        console.log('✅ Database restored successfully!');

        return true;
    } catch (error: any) {
        console.error('❌ Restore failed:', error.message);
        if (error.stderr) {
            console.error('   Details:', error.stderr);
        }
        throw error;
    }
}

async function runMigrations() {
    try {
        console.log('🔄 Running database migrations...');

        const { stdout } = await execFileAsync('npm', ['run', 'db:push'], { shell: false });

        console.log(stdout);
        console.log('✅ Migrations completed!');
    } catch (error: any) {
        console.error('⚠️  Migration warning:', error.message);
        // Don't fail the entire restore if migrations have issues
        // (they might already be applied from the backup)
    }
}

async function run() {
    try {
        // If --init-admin-only flag, just initialize admin and exit
        if (initAdminOnly) {
            await initializeAdminUser();
            process.exit(0);
        }

        // Validate backup file argument
        if (!backupFile) {
            console.error('❌ Error: Backup file path required');
            console.log('\nUsage:');
            console.log('  npm run db:restore <backup-file>');
            console.log('\nExample:');
            console.log('  npm run db:restore database/backups/backup_2025-12-12_18-00-00.sql');
            process.exit(1);
        }

        // Resolve and validate backup file path
        const { filepath, isRelative, backupsDir } = resolveBackupFilePath(backupFile);

        // Restore database
        await restoreDatabase(filepath, isRelative ? backupsDir : undefined);

        // Initialize admin user if it doesn't exist
        await initializeAdminUser();

        // Run migrations unless skipped
        if (!skipMigrations) {
            await runMigrations();
        }

        console.log('\n🎉 Database restore complete!');
        console.log('   You can now start the server and log in with:');
        console.log('   Username: admin');
        console.log('   Password: Admin@123 (if freshly initialized)');

        process.exit(0);
    } catch (error: any) {
        console.error('\n💥 Restore process failed:', error.message);
        process.exit(1);
    }
}

// Show usage information
if (args.includes('--help') || args.includes('-h')) {
    console.log(`
Database Restore Utility

Usage:
  npm run db:restore <backup-file> [options]

Options:
  --skip-migrations     Skip running migrations after restore
  --init-admin-only    Only initialize admin user (no restore)
  --help, -h           Show this help message

Examples:
  npm run db:restore database/backups/backup_2025-12-12_18-00-00.sql
  npm run db:restore database/backups/initial_backup.sql
  npm run db:restore -- database/backups/backup.sql --skip-migrations
  npm run db:restore -- --init-admin-only

Environment Variables:
  DB_HOST      Database host (default: localhost)
  DB_PORT      Database port (default: 5432)
  DB_NAME      Database name (default: integral_project_hub)
  DB_USER      Database user (default: postgres)
  DB_PASSWORD  Database password
  `);
    process.exit(0);
}

run();
