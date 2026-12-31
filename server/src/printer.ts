import path from 'path';
import fs from 'fs';
import fsp from 'fs/promises';
import { execFile } from 'child_process';
import { config } from './config';
import { BoothError } from './errors';
import { logger } from './logger';

const POWERSHELL = 'powershell.exe';
const SCRIPT_PATH = path.resolve(__dirname, '..', 'scripts', 'print-photo.ps1');

export interface PrinterInfo {
  name: string;
  isDefault: boolean;
  workOffline: boolean;
  status: number;
}

export interface PrintResult {
  printerName: string;
  copies: number;
  dryRun: boolean;
  output: string;
}

export function isWindows(): boolean {
  return process.platform === 'win32';
}

interface PowerShellResult {
  stdout: string;
  stderr: string;
}

function runPowerShell(args: string[], timeoutMs: number): Promise<PowerShellResult> {
  return new Promise((resolve, reject) => {
    execFile(
      POWERSHELL,
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', ...args],
      { timeout: timeoutMs, windowsHide: true, maxBuffer: 4 * 1024 * 1024 },
      (error, stdout, stderr) => {
        if (error) {
          const killed = (error as NodeJS.ErrnoException & { killed?: boolean }).killed === true;
          const notFound = (error as NodeJS.ErrnoException).code === 'ENOENT';
          reject(
            new BoothError(
              killed ? 'print_timeout' : notFound ? 'powershell_missing' : 'print_failed',
              killed
                ? 'The printer did not respond in time. Please ask the event staff.'
                : notFound
                  ? 'Windows PowerShell could not be started on this machine.'
                  : 'The printer rejected the job.',
              500,
              `${String(error)} ${stderr}`.trim()
            )
          );
          return;
        }
        resolve({ stdout: String(stdout), stderr: String(stderr) });
      }
    );
  });
}

export async function listPrinters(): Promise<PrinterInfo[]> {
  if (!isWindows()) return [];

  const command =
    'Get-CimInstance -ClassName Win32_Printer | ' +
    'Select-Object Name,Default,WorkOffline,PrinterStatus | ConvertTo-Json -Compress';

  const { stdout } = await runPowerShell(['-Command', command], 20000);
  const raw = stdout.trim();
  if (raw === '') return [];

  try {
    const parsed = JSON.parse(raw) as
      | Array<Record<string, unknown>>
      | Record<string, unknown>;
    const rows = Array.isArray(parsed) ? parsed : [parsed];
    return rows.map((row) => ({
      name: String(row.Name ?? ''),
      isDefault: row.Default === true,
      workOffline: row.WorkOffline === true,
      status: Number(row.PrinterStatus ?? 0)
    }));
  } catch (error) {
    throw new BoothError(
      'printer_list_failed',
      'The list of Windows printers could not be read.',
      500,
      `${String(error)} :: ${raw.slice(0, 300)}`
    );
  }
}

export async function resolvePrinterName(): Promise<string> {
  if (config.printer.name !== '') return config.printer.name;
  const printers = await listPrinters();
  const fallback = printers.find((printer) => printer.isDefault);
  return fallback?.name ?? '';
}

export async function printImageFile(filePath: string, copies?: number): Promise<PrintResult> {
  const requestedCopies = Math.max(1, Math.round(copies ?? config.printer.copies));

  if (config.printer.dryRun) {
    logger.warn('printer', `DRY RUN — not printing ${path.basename(filePath)}`);
    return {
      printerName: config.printer.name || '(dry run)',
      copies: requestedCopies,
      dryRun: true,
      output: 'PRINT_DRY_RUN'
    };
  }

  if (!isWindows()) {
    throw new BoothError(
      'printing_unsupported',
      'Printing is only available on the Windows booth machine. Set PRINT_DRY_RUN=true to test elsewhere.',
      503,
      `platform: ${process.platform}`
    );
  }

  if (!fs.existsSync(SCRIPT_PATH)) {
    throw new BoothError(
      'print_script_missing',
      'The printing helper script is missing from the booth installation.',
      500,
      SCRIPT_PATH
    );
  }

  const printerName = await resolvePrinterName();
  if (printerName === '') {
    throw new BoothError(
      'printer_not_found',
      'No Windows printer is available. Ask the event staff to check the printer.',
      503,
      'No default printer and PRINTER_NAME is empty.'
    );
  }

  const printers = await listPrinters();
  const target = printers.find((printer) => printer.name === printerName);
  if (target && target.workOffline) {
    throw new BoothError(
      'printer_offline',
      'The photo printer is offline. Ask the event staff for help.',
      503,
      `Printer '${printerName}' reports WorkOffline=true.`
    );
  }

  logger.info('printer', `Printing ${path.basename(filePath)} on '${printerName}' x${requestedCopies}`);

  const { stdout, stderr } = await runPowerShell(
    [
      '-File',
      SCRIPT_PATH,
      '-ImagePath',
      filePath,
      '-PrinterName',
      printerName,
      '-WidthInches',
      String(config.printer.widthInches),
      '-HeightInches',
      String(config.printer.heightInches),
      '-Copies',
      String(requestedCopies)
    ],
    config.printer.timeoutMs
  );

  if (!stdout.includes('PRINT_OK')) {
    throw new BoothError(
      'print_failed',
      'The photo could not be printed. Ask the event staff for help.',
      500,
      `${stdout} ${stderr}`.trim()
    );
  }

  logger.info('printer', `Print job accepted by '${printerName}'`);
  return { printerName, copies: requestedCopies, dryRun: false, output: stdout.trim() };
}

export async function clearPrintQueue(): Promise<string> {
  if (!isWindows()) return 'Print queue control is only available on Windows.';

  const printerName = await resolvePrinterName();
  if (printerName === '') return 'No printer configured, nothing to clear.';

  const command =
    `$name = '${printerName.replace(/'/g, "''")}'; ` +
    'try { Get-PrintJob -PrinterName $name -ErrorAction Stop | Remove-PrintJob -ErrorAction SilentlyContinue; ' +
    "Write-Output 'QUEUE_CLEARED' } catch { Write-Output ('QUEUE_SKIPPED ' + $_.Exception.Message) }";

  const { stdout } = await runPowerShell(['-Command', command], 20000);
  return stdout.trim() || 'QUEUE_CLEARED';
}

export async function removeTempFile(filePath: string): Promise<void> {
  try {
    await fsp.unlink(filePath);
  } catch {
    /* temp files are also swept by the retention job */
  }
}
