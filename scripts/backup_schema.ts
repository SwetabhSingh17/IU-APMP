import 'dotenv/config';
import { execFile } from 'child_process';
import { promisify } from 'util';
import * as path from 'path';
import * as fs from 'fs/promises';

const execFileAsync = promisify(execFile);

// Parse command line arguments
const args = process.argv.slice(2);
const schemaOnly = args.includes('--schema-only');
const outputArg = args.find(arg => arg.startsWith('--output='));
const outputPath = outputArg !== undefined ? outputArg.slice('--output='.length) : undefined;

// Get database configuration from environment variables
const dbConfig = {
  host: process.env.DB_HOST || 'localhost',
  port: process.env.DB_PORT || '5432',
  database: process.env.DB_NAME || 'integral_project_hub',
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || '',
};

function resolveBackupOutputPath(backupsDir: string, customOutput: string | undefined, isSchemaOnly: boolean): string {
  const resolvedBackupsDir = path.resolve(backupsDir);
  let filename: string;

  if (customOutput !== undefined) {
    const trimmed = customOutput.trim();
    const baseName = path.basename(trimmed);
    if (
      !trimmed ||
      trimmed !== baseName ||
      baseName === '.' ||
      baseName === '..' ||
      trimmed.includes('/') ||
      trimmed.includes('\\')
    ) {
      throw new Error(
        `Invalid --output filename "${customOutput}". Provide a simple filename without path separators or traversal.`
      );
    }
    filename = baseName;
  } else {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').split('T').join('_').split('.')[0];
    filename = `backup_${isSchemaOnly ? 'schema_' : ''}${timestamp}.sql`;
  }

  const filepath = path.resolve(resolvedBackupsDir, filename);
  const rel = path.relative(resolvedBackupsDir, filepath);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel) || path.dirname(filepath) !== resolvedBackupsDir) {
    throw new Error(`Output path must remain inside ${resolvedBackupsDir}`);
  }
  return filepath;
}

async function createBackup() {
  try {
    console.log('🔄 Creating database backup...');
    console.log(`   Database: ${dbConfig.database}`);
    console.log(`   Mode: ${schemaOnly ? 'Schema Only' : 'Full Backup (Schema + Data)'}`);

    // Create backups directory if it doesn't exist
    const backupsDir = path.resolve(process.cwd(), 'database', 'backups');
    await fs.mkdir(backupsDir, { recursive: true, mode: 0o700 });

    // Resolve and validate output path stays inside backupsDir
    const filepath = resolveBackupOutputPath(backupsDir, outputPath, schemaOnly);

    // Build pg_dump argument array (no shell interpolation)
    const pgDumpArgs = [
      '-h', dbConfig.host,
      '-p', dbConfig.port,
      '-U', dbConfig.user,
      '-d', dbConfig.database,
      ...(schemaOnly ? ['--schema-only'] : []),
      '--no-owner',
      '--no-acl',
      '-f', filepath,
    ];

    // Set password via environment variable
    const env = { ...process.env, PGPASSWORD: dbConfig.password };

    // Execute pg_dump without shell
    await execFileAsync('pg_dump', pgDumpArgs, { env, shell: false });

    // Restrict backup file permissions to owner read/write only
    await fs.chmod(filepath, 0o600);

    // Get file size
    const stats = await fs.stat(filepath);
    const fileSizeKB = (stats.size / 1024).toFixed(2);

    console.log('✅ Backup created successfully!');
    console.log(`   File: ${filepath}`);
    console.log(`   Size: ${fileSizeKB} KB`);
    
    return filepath;
  } catch (error: any) {
    console.error('❌ Backup failed:', error.message);
    if (error.stderr) {
      console.error('   Details:', error.stderr);
    }
    process.exit(1);
  }
}

// Show usage information
if (args.includes('--help') || args.includes('-h')) {
  console.log(`
Database Backup Utility

Usage:
  npm run db:backup [options]

Options:
  --schema-only          Create schema-only backup (no data)
  --output=<filename>    Specify custom output filename
  --help, -h            Show this help message

Examples:
  npm run db:backup
  npm run db:backup -- --schema-only
  npm run db:backup -- --output=my_backup.sql

Environment Variables:
  DB_HOST      Database host (default: localhost)
  DB_PORT      Database port (default: 5432)
  DB_NAME      Database name (default: integral_project_hub)
  DB_USER      Database user (default: postgres)
  DB_PASSWORD  Database password
  `);
  process.exit(0);
}

createBackup();
